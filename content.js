(() => {
  if (window.__XIAOYA_COURSE_DOWNLOADER__) return;

  const FS_CONCURRENCY = 3;
  const FS_MAX_ATTEMPTS = 3;
  const URL_WATCH_MS = 1200;
  const SUMMARY_ITEM_ID = 'course_summary_md';

  const FILTER_TABS = [
    { key: 'all', label: '全部' },
    { key: 'outline', label: '大纲' },
    { key: 'ppt', label: 'PPT' },
    { key: 'pdf', label: 'PDF' },
    { key: 'wordText', label: '文稿' },
  ];

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const escapeHtml = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const matchesTab = (item, tabKey) => {
    if (tabKey === 'all') return true;
    if (tabKey === 'outline') return item.category === 'outline' || item.category === 'summary';
    if (tabKey === 'ppt') return item.category === 'ppt';
    if (tabKey === 'pdf') return item.category === 'pdf';
    if (tabKey === 'wordText') return item.category === 'word' || item.category === 'text';
    return true;
  };

  const getFileExtensionLabel = (item) => {
    if (item.category === 'summary') return 'MD';
    const dot = String(item.name || '').lastIndexOf('.');
    if (dot > 0 && dot < item.name.length - 1) {
      const ext = item.name.slice(dot + 1).toUpperCase();
      if (ext.length <= 5) return ext;
    }
    return item.typeLabel || 'DOC';
  };

  const getFileToneClass = (item) => {
    if (!item.downloadable) return 'locked';
    if (item.category === 'ppt') return 'ppt';
    if (item.category === 'pdf' || item.docSubCategory === 'pdf') return 'pdf';
    if (item.category === 'word' || item.category === 'outline' || item.docSubCategory === 'word') return 'doc';
    return '';
  };

  const state = {
    groupId: '',
    open: false,
    loading: false,
    error: '',
    snapshot: null,
    activeTab: 'all',
    excludedIds: new Set(),
    running: false,
    cancelled: false,
    mode: '',
    jobId: '',
    port: null,
    abortCtrl: null,
    progress: null,
    lastResult: null,
  };

  let els = null;
  let lastUrl = '';
  let dockSizeKey = '';
  let panelSizeKey = '';

  const getApi = () => window.__XIAOYA_API__;
  const getTheme = () => window.__XIAOYA_UI_THEME__;

  const isDarkScheme = () =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

  const syncLiquidGlassFilters = (force = false) => {
    const theme = getTheme();
    if (!els || !theme?.applyGlisseGlass) return;
    const dark = isDarkScheme();
    const themeTag = dark ? 'd' : 'l';

    const dockRect = els.dock.getBoundingClientRect();
    if (dockRect.width > 40 && dockRect.height > 20) {
      const nextKey = `${Math.round(dockRect.width)}x${Math.round(dockRect.height)}_${themeTag}`;
      if (force || nextKey !== dockSizeKey) {
        dockSizeKey = nextKey;
        theme.applyGlisseGlass({
          rootNode: els.shadow,
          element: els.dock,
          baseId: 'xy-lg-dock',
          width: dockRect.width,
          height: dockRect.height,
          radius: dockRect.height / 2,
          maxDepth: 22,
          depthRatio: 0.34,
          strength: 1.9,
          dispersion: 0.6,
          blurPx: 4,
          saturate: 1.9,
          brightness: dark ? 1.06 : 1.03,
          isDark: dark,
        });
      }
    }

    if (state.open) {
      const panelRect = els.popover.getBoundingClientRect();
      if (panelRect.width > 120 && panelRect.height > 120) {
        const nextKey = `${Math.round(panelRect.width)}x${Math.round(panelRect.height)}_${themeTag}`;
        if (force || nextKey !== panelSizeKey) {
          panelSizeKey = nextKey;
          theme.applyGlisseGlass({
            rootNode: els.shadow,
            element: els.popover,
            baseId: 'xy-lg-panel',
            width: panelRect.width,
            height: panelRect.height,
            radius: window.innerWidth <= 640 ? 22 : 26,
            maxDepth: 34,
            depthRatio: 0.28,
            strength: 1.75,
            dispersion: 0.55,
            blurPx: 14,
            saturate: 1.9,
            brightness: dark ? 1.05 : 1.03,
            isDark: dark,
          });
        }
      }
    }
  };

  const syncSegmentedThumb = () => {
    if (!els || !els.segThumb) return;
    const activeBtn = els.tabsWrap.querySelector('.xy-tab.active');
    if (!activeBtn) {
      els.segThumb.style.opacity = '0';
      return;
    }
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width <= 0) return;
    els.segThumb.style.width = `${width}px`;
    els.segThumb.style.transform = `translateX(${left}px)`;
    els.segThumb.style.opacity = '1';
  };

  const getSummaryVirtualItem = (snap) => {
    const parts = [];
    if (snap.outline.sections.length > 0) parts.push(`${snap.outline.sections.length} 项概况`);
    if (snap.announcements.length > 0) parts.push(`${snap.announcements.length} 条公告`);
    if (snap.tasks.length > 0) parts.push(`${snap.tasks.length} 项任务`);
    const restrictedCount = snap.documents.filter((d) => !d.downloadable).length;
    if (restrictedCount > 0) parts.push(`含 ${restrictedCount} 项预览链接`);
    return {
      id: SUMMARY_ITEM_ID,
      source: 'summary',
      name: '00_课程资料汇总.md',
      folderDisplay: parts.length > 0 ? `自动整理 · ${parts.join('、')}` : '自动整理课程概况与目录索引',
      relPath: '00_课程资料汇总.md',
      category: 'summary',
      typeLabel: 'MD',
      downloadable: true,
    };
  };

  const getDownloadableItems = () => {
    if (!state.snapshot) return [];
    const summaryItem = getSummaryVirtualItem(state.snapshot);
    const files = state.snapshot.allItems.filter((item) => item.downloadable);
    return [summaryItem, ...files];
  };

  const getSelectedItems = () =>
    getDownloadableItems().filter((item) => !state.excludedIds.has(item.id));

  const getVisibleDownloadableItems = () =>
    getDownloadableItems().filter((item) => matchesTab(item, state.activeTab));

  const getVisibleRestrictedItems = () => {
    if (!state.snapshot) return [];
    return state.snapshot.documents.filter(
      (item) => !item.downloadable && matchesTab(item, state.activeTab)
    );
  };

  const getIconForItem = (item, icons) => {
    if (!item.downloadable) return icons.lock || '';
    if (item.category === 'summary') return icons.summary || '';
    if (item.category === 'ppt') return icons.slides || '';
    return icons.file || '';
  };

  const updateDock = () => {
    if (!els) return;
    if (!state.groupId) {
      els.dot.className = 'xy-dot idle';
      els.courseTitle.textContent = '小雅资料助手';
      els.statusText.textContent = '进入课程后导出';
      els.listBtn.disabled = true;
      els.quickBtn.disabled = true;
      els.listBtn.classList.remove('open');
      requestAnimationFrame(() => syncLiquidGlassFilters());
      return;
    }

    els.listBtn.disabled = false;
    els.quickBtn.disabled = state.running || state.loading;

    if (state.running && state.progress) {
      els.dot.className = 'xy-dot busy';
      els.courseTitle.textContent = state.snapshot?.course.name || '当前课程';
      els.statusText.textContent = `导出中 ${state.progress.completed}/${state.progress.total}`;
    } else if (state.loading) {
      els.dot.className = 'xy-dot busy';
      els.courseTitle.textContent = state.snapshot?.course.name || '正在读取课程';
      els.statusText.textContent = '扫描目录中';
    } else if (state.error) {
      els.dot.className = 'xy-dot danger';
      els.courseTitle.textContent = '读取失败';
      els.statusText.textContent = '打开查看原因';
    } else if (state.snapshot) {
      const count = getSelectedItems().length;
      els.dot.className = 'xy-dot';
      els.courseTitle.textContent = state.snapshot.course.name;
      els.statusText.textContent = `${count} 份可导出`;
    } else {
      els.dot.className = 'xy-dot idle';
      els.courseTitle.textContent = '当前课程';
      els.statusText.textContent = '点清单查看';
    }

    requestAnimationFrame(() => syncLiquidGlassFilters());
  };

  const renderProgress = () => {
    if (!els) return;
    const p = state.progress;
    const res = state.lastResult;

    if (!state.running && !res) {
      els.progressBox.style.display = 'none';
      return;
    }

    els.progressBox.style.display = 'block';
    els.resultActions.innerHTML = '';
    els.failList.style.display = 'none';
    els.failList.innerHTML = '';

    if (state.running && p) {
      const pct = p.total > 0 ? Math.min(100, Math.round((p.completed / p.total) * 100)) : 0;
      els.progressText.textContent = p.phaseLabel || `正在下载 ${p.completed} / ${p.total}`;
      els.barFill.className = 'xy-bar-fill';
      els.barFill.style.width = `${pct}%`;
      els.progressFile.textContent = p.currentLabel || '';
      els.cancelBtn.style.display = 'inline-flex';
      return;
    }

    els.cancelBtn.style.display = 'none';
    if (!res) return;

    const failedCount = (res.failed || []).length;
    if (res.cancelled) {
      els.progressText.textContent = `已取消（已完成 ${res.succeeded} / ${res.total}）`;
      els.barFill.className = 'xy-bar-fill danger';
      els.barFill.style.width = `${res.total > 0 ? Math.round((res.succeeded / res.total) * 100) : 0}%`;
    } else if (failedCount > 0) {
      els.progressText.textContent = `已完成 ${res.succeeded} / ${res.total}，${failedCount} 项失败`;
      els.barFill.className = 'xy-bar-fill danger';
      els.barFill.style.width = '100%';
    } else {
      els.progressText.textContent = `已导出 ${res.succeeded} 项`;
      els.barFill.className = 'xy-bar-fill ok';
      els.barFill.style.width = '100%';
    }

    els.progressFile.textContent = res.targetHint || '';

    if (typeof res.revealDownloadId === 'number') {
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'xy-link-btn';
      revealBtn.textContent = '在访达中显示';
      revealBtn.addEventListener('click', () => {
        try {
          const port = chrome.runtime.connect({ name: 'xiaoya-download' });
          port.postMessage({ type: 'REVEAL_DOWNLOAD', downloadId: res.revealDownloadId });
          setTimeout(() => port.disconnect(), 400);
        } catch {}
      });
      els.resultActions.appendChild(revealBtn);
    }

    if (failedCount > 0) {
      els.failList.style.display = 'block';
      for (const f of res.failed) {
        const li = document.createElement('li');
        li.textContent = `${f.label}：${f.error}`;
        els.failList.appendChild(li);
      }
    }
  };

  const renderTabs = () => {
    if (!els || !state.snapshot) return;
    const allDown = getDownloadableItems();
    const allRest = state.snapshot.documents.filter((d) => !d.downloadable);
    const counts = {
      all: allDown.length,
      outline: allDown.filter((i) => matchesTab(i, 'outline')).length,
      ppt: allDown.filter((i) => matchesTab(i, 'ppt')).length + allRest.filter((i) => matchesTab(i, 'ppt')).length,
      pdf: allDown.filter((i) => matchesTab(i, 'pdf')).length + allRest.filter((i) => matchesTab(i, 'pdf')).length,
      wordText:
        allDown.filter((i) => matchesTab(i, 'wordText')).length +
        allRest.filter((i) => matchesTab(i, 'wordText')).length,
    };

    for (const oldBtn of els.tabsWrap.querySelectorAll('.xy-tab')) {
      oldBtn.remove();
    }

    for (const tab of FILTER_TABS) {
      if (tab.key !== 'all' && counts[tab.key] === 0) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `xy-tab${state.activeTab === tab.key ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.activeTab === tab.key));
      btn.innerHTML = `<span>${tab.label}</span><span class="xy-tab-count">${counts[tab.key]}</span>`;
      btn.addEventListener('click', () => {
        state.activeTab = tab.key;
        renderBody();
      });
      els.tabsWrap.appendChild(btn);
    }

    const visibleDown = getVisibleDownloadableItems();
    const allVisibleChecked =
      visibleDown.length > 0 && visibleDown.every((item) => !state.excludedIds.has(item.id));
    els.toggleAllBtn.textContent = allVisibleChecked ? '取消本组' : '全选本组';
    els.toggleAllBtn.disabled = state.running || visibleDown.length === 0;

    requestAnimationFrame(syncSegmentedThumb);
  };

  const renderBody = () => {
    if (!els) return;
    const icons = getTheme()?.ICONS || {};
    els.refreshBtn.disabled = state.running || state.loading;

    if (state.loading) {
      els.titleEl.textContent = state.snapshot?.course.name || '课程资料导出';
      els.subEl.textContent = '正在扫描课程大纲、公告与课件目录…';
      els.toolbar.style.display = 'none';
      els.listScroll.innerHTML = '<div class="xy-empty-msg">正在读取当前课程资源…</div>';
      els.footSummary.textContent = '';
      els.downloadBtn.disabled = true;
      els.pickDirBtn.disabled = true;
      updateDock();
      return;
    }

    if (state.error) {
      els.titleEl.textContent = '课程资料导出';
      els.subEl.textContent = `课程编号 ${state.groupId || '-'}`;
      els.toolbar.style.display = 'none';
      els.listScroll.innerHTML = `<div class="xy-error-bar">${escapeHtml(state.error)}</div><div class="xy-empty-msg">请点右上角刷新重试。</div>`;
      els.footSummary.textContent = '';
      els.downloadBtn.disabled = true;
      els.pickDirBtn.disabled = true;
      updateDock();
      return;
    }

    if (!state.snapshot) {
      els.titleEl.textContent = '课程资料导出';
      els.subEl.textContent = '进入具体课程页后自动扫描';
      els.toolbar.style.display = 'none';
      els.listScroll.innerHTML = '<div class="xy-empty-msg">请先进入任一小雅课程空间。</div>';
      els.footSummary.textContent = '';
      els.downloadBtn.disabled = true;
      els.pickDirBtn.disabled = true;
      updateDock();
      return;
    }

    const snap = state.snapshot;
    const openDocs = snap.documents.filter((d) => d.downloadable);
    const restrictedDocs = snap.documents.filter((d) => !d.downloadable);

    els.titleEl.textContent = snap.course.name;
    const subParts = [
      snap.course.teacher || '',
      `课件 ${openDocs.length}`,
      snap.outline.attachments.length > 0 ? `大纲 ${snap.outline.attachments.length}` : '',
      snap.skippedMediaCount > 0 ? `已跳 ${snap.skippedMediaCount} 视频` : '',
    ].filter(Boolean);
    els.subEl.textContent = subParts.join(' · ');

    els.toolbar.style.display = 'flex';
    renderTabs();

    const visibleDown = getVisibleDownloadableItems();
    const visibleRest = getVisibleRestrictedItems();

    const frag = document.createDocumentFragment();
    if (visibleDown.length === 0 && visibleRest.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'xy-empty-msg';
      empty.textContent = '该分类下没有文档。';
      frag.appendChild(empty);
    } else {
      for (const item of visibleDown) {
        const row = document.createElement('label');
        row.className = 'xy-row';
        const checked = !state.excludedIds.has(item.id);
        const tone = getFileToneClass(item);
        row.innerHTML = `
          <input class="xy-cb" type="checkbox" ${checked ? 'checked' : ''} ${state.running ? 'disabled' : ''} />
          <span class="xy-file-ico ${tone}">${getIconForItem(item, icons)}</span>
          <span class="xy-file-body">
            <div class="xy-file-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
            <div class="xy-file-sub" title="${escapeHtml(item.folderDisplay)}">${escapeHtml(item.folderDisplay)}</div>
          </span>
          <span class="xy-ext">${escapeHtml(getFileExtensionLabel(item))}</span>
        `;
        const cb = row.querySelector('input');
        cb.addEventListener('change', () => {
          if (cb.checked) state.excludedIds.delete(item.id);
          else state.excludedIds.add(item.id);
          renderBody();
        });
        frag.appendChild(row);
      }

      if (visibleRest.length > 0) {
        const groupHead = document.createElement('div');
        groupHead.className = 'xy-group-label';
        groupHead.innerHTML = `<span>平台未开放下载（自动跳过）</span><span>${visibleRest.length} 份</span>`;
        frag.appendChild(groupHead);

        for (const item of visibleRest) {
          const row = document.createElement('div');
          row.className = 'xy-row restricted';
          row.innerHTML = `
            <span class="xy-file-ico locked" title="未开放下载">${icons.lock || ''}</span>
            <span class="xy-file-body">
              <div class="xy-file-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
              <div class="xy-file-sub" title="${escapeHtml(item.folderDisplay)}">${escapeHtml(item.folderDisplay)}</div>
            </span>
            <a class="xy-preview-link" href="${escapeHtml(item.pageUrl)}" target="_blank" rel="noopener">
              <span>预览</span>${icons.external || ''}
            </a>
          `;
          frag.appendChild(row);
        }
      }
    }

    els.listScroll.innerHTML = '';
    els.listScroll.appendChild(frag);

    const selected = getSelectedItems();
    const totalDown = getDownloadableItems().length;
    const summaryParts = [`已选 ${selected.length} / ${totalDown} 份`];
    if (restrictedDocs.length > 0) summaryParts.push(`跳过 ${restrictedDocs.length} 份受限`);
    els.footSummary.textContent = summaryParts.join(' · ');

    els.downloadBtn.disabled = state.running || selected.length === 0;
    els.pickDirBtn.disabled =
      state.running || selected.length === 0 || typeof window.showDirectoryPicker !== 'function';
    els.downloadBtn.textContent = state.running
      ? '导出中…'
      : selected.length > 0
      ? `下载（${selected.length}）`
      : '请选择文档';

    renderProgress();
    updateDock();
  };

  const refreshSnapshot = async () => {
    const api = getApi();
    if (!api || !state.groupId || state.running) return;
    state.loading = true;
    state.error = '';
    renderBody();

    try {
      if (window.__XIAOYA_PREVIEW_SNAPSHOT__) {
        state.snapshot = window.__XIAOYA_PREVIEW_SNAPSHOT__;
      } else {
        state.snapshot = await api.fetchCourseSnapshot(state.groupId);
      }
      state.activeTab = 'all';
      state.excludedIds.clear();
    } catch (err) {
      state.snapshot = null;
      state.error = err?.message || '读取课程资料失败';
    } finally {
      state.loading = false;
      renderBody();
    }
  };

  const buildBatchPayload = async () => {
    const api = getApi();
    const snap = state.snapshot;
    if (!api || !snap) return { rootDir: '', batchItems: [], resolveFailed: [] };

    const rootDir = `${api.EXPORT_ROOT}/${snap.course.folderName}`;
    const selected = getSelectedItems();
    const batchItems = [];
    const resolveFailed = [];

    const remoteFiles = selected.filter((item) => item.source !== 'summary');
    const includeSummary = selected.some((item) => item.id === SUMMARY_ITEM_ID);

    if (includeSummary) {
      const md = api.buildCourseMarkdownSummary(snap);
      batchItems.push({
        id: SUMMARY_ITEM_ID,
        label: '00_课程资料汇总.md',
        relPath: '00_课程资料汇总.md',
        filename: `${rootDir}/00_课程资料汇总.md`,
        textContent: md,
        mimeType: 'text/markdown;charset=utf-8',
        isAnchor: true,
      });
    }

    for (let i = 0; i < remoteFiles.length; i += 1) {
      if (state.cancelled) break;
      const item = remoteFiles[i];
      state.progress = {
        phaseLabel: `解析下载地址 ${i + 1} / ${remoteFiles.length}`,
        total: remoteFiles.length,
        completed: i,
        currentLabel: item.name,
      };
      renderProgress();
      updateDock();

      try {
        const url = await api.resolveDownloadUrl(item);
        batchItems.push({
          id: item.id,
          label: item.name,
          relPath: item.relPath,
          filename: `${rootDir}/${item.relPath}`,
          url,
          isAnchor: batchItems.length === 0,
        });
      } catch (err) {
        resolveFailed.push({
          id: item.id,
          label: item.name,
          filename: `${rootDir}/${item.relPath}`,
          error: err?.message || '获取下载地址失败',
        });
      }
    }

    return { rootDir, batchItems, resolveFailed };
  };

  const startViaChromeDownloads = async () => {
    if (state.running || !state.snapshot) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.connect) {
      state.lastResult = {
        cancelled: false,
        total: 0,
        succeeded: 0,
        failed: [{ label: '下载通道', error: '当前页面不在扩展运行环境中' }],
      };
      renderProgress();
      return;
    }

    state.running = true;
    state.cancelled = false;
    state.mode = 'downloads';
    state.lastResult = null;
    state.progress = { phaseLabel: '准备下载任务…', total: 1, completed: 0, currentLabel: '' };
    renderBody();

    const { rootDir, batchItems, resolveFailed } = await buildBatchPayload();

    if (state.cancelled || batchItems.length === 0) {
      state.running = false;
      state.lastResult = {
        cancelled: state.cancelled,
        total: batchItems.length + resolveFailed.length,
        succeeded: 0,
        failed: resolveFailed,
        targetHint: `保存路径：下载/${rootDir}`,
      };
      renderBody();
      return;
    }

    const jobId = `xy_${Date.now()}`;
    state.jobId = jobId;
    const port = chrome.runtime.connect({ name: 'xiaoya-download' });
    state.port = port;

    port.onMessage.addListener((msg) => {
      if (!msg || msg.jobId !== jobId) return;
      if (msg.type === 'PROGRESS') {
        state.progress = {
          phaseLabel: `正在下载 ${msg.completed} / ${msg.total}`,
          total: msg.total,
          completed: msg.completed,
          currentLabel: msg.currentLabel || '',
        };
        renderProgress();
        updateDock();
        return;
      }
      if (msg.type === 'DONE') {
        state.running = false;
        state.port = null;
        try {
          port.disconnect();
        } catch {}
        state.lastResult = {
          cancelled: Boolean(msg.cancelled),
          total: msg.total + resolveFailed.length,
          succeeded: msg.succeeded,
          failed: [...resolveFailed, ...(msg.failed || [])],
          revealDownloadId: msg.revealDownloadId,
          targetHint: `已保存至：下载/${rootDir}`,
        };
        renderBody();
      }
    });

    port.onDisconnect.addListener(() => {
      if (state.running && state.jobId === jobId) {
        state.running = false;
        state.port = null;
        state.lastResult = {
          cancelled: false,
          total: batchItems.length + resolveFailed.length,
          succeeded: 0,
          failed: [...resolveFailed, { label: '下载服务', error: '后台连接中断，请重试' }],
          targetHint: `目标路径：下载/${rootDir}`,
        };
        renderBody();
      }
    });

    port.postMessage({ type: 'START_BATCH', jobId, items: batchItems });
  };

  const writeFileToDir = async (rootHandle, relPath, blobOrText) => {
    const parts = relPath.split('/').filter(Boolean);
    let dir = rootHandle;
    for (let i = 0; i < parts.length - 1; i += 1) {
      dir = await dir.getDirectoryHandle(parts[i], { create: true });
    }
    const fileHandle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    const writable = await fileHandle.createWritable();
    try {
      await writable.write(blobOrText);
    } finally {
      await writable.close();
    }
  };

  const startViaDirectoryPicker = async () => {
    if (state.running || !state.snapshot || typeof window.showDirectoryPicker !== 'function') return;

    let baseHandle = null;
    try {
      baseHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    } catch {
      return;
    }

    const courseDirHandle = await baseHandle.getDirectoryHandle(state.snapshot.course.folderName, {
      create: true,
    });

    state.running = true;
    state.cancelled = false;
    state.mode = 'fs';
    state.abortCtrl = new AbortController();
    state.lastResult = null;
    state.progress = { phaseLabel: '准备写入目录…', total: 1, completed: 0, currentLabel: '' };
    renderBody();

    const { batchItems, resolveFailed } = await buildBatchPayload();
    const total = batchItems.length;
    let cursor = 0;
    let completed = 0;
    let succeeded = 0;
    const failed = [...resolveFailed];

    const worker = async () => {
      while (true) {
        if (state.cancelled) return;
        const idx = cursor;
        cursor += 1;
        if (idx >= total) return;

        const item = batchItems[idx];
        state.progress = {
          phaseLabel: `正在保存 ${completed} / ${total}`,
          total,
          completed,
          currentLabel: item.label,
        };
        renderProgress();
        updateDock();

        let lastErr = null;
        let ok = false;
        for (let att = 1; att <= FS_MAX_ATTEMPTS && !ok; att += 1) {
          if (state.cancelled) break;
          try {
            if (typeof item.textContent === 'string') {
              await writeFileToDir(courseDirHandle, item.relPath, item.textContent);
            } else {
              const res = await fetch(item.url, { signal: state.abortCtrl.signal });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const blob = await res.blob();
              await writeFileToDir(courseDirHandle, item.relPath, blob);
            }
            ok = true;
          } catch (err) {
            lastErr = err;
            if (state.cancelled || err?.name === 'AbortError') break;
            if (att < FS_MAX_ATTEMPTS) await sleep(1200 * att);
          }
        }

        if (ok) {
          succeeded += 1;
        } else if (!state.cancelled) {
          failed.push({
            id: item.id,
            label: item.label,
            error: lastErr?.message || '写入失败',
          });
        }
        completed += 1;
        state.progress = {
          phaseLabel: `正在保存 ${completed} / ${total}`,
          total,
          completed,
          currentLabel: item.label,
        };
        renderProgress();
        updateDock();
      }
    };

    const workers = Math.min(FS_CONCURRENCY, Math.max(1, total));
    await Promise.all(Array.from({ length: workers }, () => worker()));

    state.running = false;
    state.abortCtrl = null;
    state.lastResult = {
      cancelled: state.cancelled,
      total: total + resolveFailed.length,
      succeeded,
      failed,
      targetHint: `已保存至所选目录/${state.snapshot.course.folderName}`,
    };
    renderBody();
  };

  const cancelCurrent = () => {
    if (!state.running) return;
    state.cancelled = true;
    if (state.mode === 'downloads' && state.port) {
      try {
        state.port.postMessage({ type: 'CANCEL_BATCH', jobId: state.jobId });
      } catch {}
    } else if (state.mode === 'fs' && state.abortCtrl) {
      state.abortCtrl.abort();
    }
    renderProgress();
  };

  const setOpen = (nextOpen) => {
    if (!state.groupId && nextOpen) return;
    state.open = Boolean(nextOpen);
    if (!els) return;
    els.popover.classList.toggle('open', state.open);
    els.listBtn.classList.toggle('open', state.open);
    els.listBtn.setAttribute('aria-expanded', String(state.open));
    if (state.open && !state.snapshot && !state.loading) {
      refreshSnapshot();
    } else if (state.open) {
      renderBody();
    }
    if (state.open) {
      requestAnimationFrame(() => {
        syncSegmentedThumb();
        syncLiquidGlassFilters();
      });
    }
  };

  const bindPointerGlint = (el, mxVar, myVar, opVar) => {
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty(mxVar, `${Math.round(e.clientX - rect.left)}px`);
      el.style.setProperty(myVar, `${Math.round(e.clientY - rect.top)}px`);
      el.style.setProperty(opVar, '1');
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty(opVar, '0');
    });
  };

  const ensureUI = () => {
    if (els || !document.body) return;
    const theme = getTheme();
    const icons = theme?.ICONS || {};

    const host = document.createElement('div');
    host.id = 'xiaoya-course-downloader-host';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${theme?.BASE_CSS || ''}</style>
      <div class="xy-popover" id="xyPopover" role="dialog" aria-label="课程资料清单">
        <div class="xy-rim-overlay" aria-hidden="true"></div>
        <div class="xy-pop-head">
          <div class="xy-pop-title-wrap">
            <div class="xy-pop-title" id="xyTitle">课程资料导出</div>
            <div class="xy-pop-sub" id="xySub">读取中…</div>
          </div>
          <div class="xy-head-tools">
            <button class="xy-icon-btn" id="xyRefreshBtn" type="button" aria-label="刷新课程资料" title="刷新">${icons.refresh || '↻'}</button>
            <button class="xy-icon-btn" id="xyCloseBtn" type="button" aria-label="关闭面板" title="关闭">${icons.close || '×'}</button>
          </div>
        </div>

        <div class="xy-toolbar" id="xyToolbar">
          <div class="xy-seg-track" id="xyTabs" role="tablist">
            <div class="xy-seg-thumb" id="xySegThumb" aria-hidden="true"></div>
          </div>
          <button class="xy-toolbar-action" id="xyToggleAllBtn" type="button">取消本组</button>
        </div>

        <div class="xy-list-scroll" id="xyListScroll"></div>

        <div class="xy-pop-foot">
          <div class="xy-foot-row">
            <div class="xy-foot-summary" id="xyFootSummary"></div>
            <div class="xy-btn-group">
              <button class="xy-btn" id="xyPickDirBtn" type="button" title="保存到本机指定文件夹">${icons.folder || ''}<span>指定目录</span></button>
              <button class="xy-btn primary" id="xyDownloadBtn" type="button">下载</button>
            </div>
          </div>

          <div class="xy-progress" id="xyProgressBox" style="display:none;">
            <div class="xy-progress-head">
              <span id="xyProgressText"></span>
              <button class="xy-link-btn muted" id="xyCancelBtn" type="button" style="display:none;">取消</button>
            </div>
            <div class="xy-bar-track"><div class="xy-bar-fill" id="xyBarFill"></div></div>
            <div class="xy-progress-file" id="xyProgressFile"></div>
            <div class="xy-btn-group" id="xyResultActions" style="margin-top:6px;"></div>
            <ul class="xy-fail-list" id="xyFailList" style="display:none;"></ul>
          </div>
        </div>
      </div>

      <div class="xy-dock" id="xyDock" role="toolbar" aria-label="小雅课程资料助手">
        <div class="xy-rim-overlay" aria-hidden="true"></div>
        <div class="xy-identity">
          <span class="xy-dot idle" id="xyDot"></span>
          <span class="xy-course-title" id="xyCourseTitle">小雅资料助手</span>
          <span class="xy-status" id="xyStatusText"></span>
        </div>
        <span class="xy-vdiv"></span>
        <div class="xy-actions">
          <button class="xy-dock-btn" id="xyListBtn" type="button" aria-expanded="false">
            ${icons.list || ''}
            <span>清单</span>
          </button>
          <button class="xy-dock-btn primary" id="xyQuickBtn" type="button">
            ${icons.download || ''}
            <span>一键导出</span>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(host);

    const q = (id) => shadow.getElementById(id);
    els = {
      host,
      shadow,
      dock: q('xyDock'),
      dot: q('xyDot'),
      courseTitle: q('xyCourseTitle'),
      statusText: q('xyStatusText'),
      listBtn: q('xyListBtn'),
      quickBtn: q('xyQuickBtn'),
      popover: q('xyPopover'),
      titleEl: q('xyTitle'),
      subEl: q('xySub'),
      refreshBtn: q('xyRefreshBtn'),
      closeBtn: q('xyCloseBtn'),
      toolbar: q('xyToolbar'),
      tabsWrap: q('xyTabs'),
      segThumb: q('xySegThumb'),
      toggleAllBtn: q('xyToggleAllBtn'),
      listScroll: q('xyListScroll'),
      footSummary: q('xyFootSummary'),
      downloadBtn: q('xyDownloadBtn'),
      pickDirBtn: q('xyPickDirBtn'),
      progressBox: q('xyProgressBox'),
      progressText: q('xyProgressText'),
      progressFile: q('xyProgressFile'),
      barFill: q('xyBarFill'),
      cancelBtn: q('xyCancelBtn'),
      resultActions: q('xyResultActions'),
      failList: q('xyFailList'),
    };

    bindPointerGlint(els.dock, '--mx', '--my', '--glint');
    bindPointerGlint(els.popover, '--mx', '--my', '--glint');

    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener?.('change', () => syncLiquidGlassFilters(true));
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        syncLiquidGlassFilters();
        if (state.open) syncSegmentedThumb();
      });
      ro.observe(els.dock);
      ro.observe(els.popover);
    }

    els.listBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!state.open);
    });

    els.quickBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.groupId || state.running) return;
      setOpen(true);
      if (!state.snapshot) {
        await refreshSnapshot();
      }
      if (state.snapshot && getSelectedItems().length > 0) {
        startViaChromeDownloads();
      }
    });

    els.closeBtn.addEventListener('click', () => setOpen(false));
    els.refreshBtn.addEventListener('click', () => refreshSnapshot());

    els.toggleAllBtn.addEventListener('click', () => {
      if (state.running) return;
      const visible = getVisibleDownloadableItems();
      const allChecked = visible.every((item) => !state.excludedIds.has(item.id));
      for (const item of visible) {
        if (allChecked) state.excludedIds.add(item.id);
        else state.excludedIds.delete(item.id);
      }
      renderBody();
    });

    els.downloadBtn.addEventListener('click', () => startViaChromeDownloads());
    els.pickDirBtn.addEventListener('click', () => startViaDirectoryPicker());
    els.cancelBtn.addEventListener('click', () => cancelCurrent());

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.open) setOpen(false);
    });

    document.addEventListener('mousedown', (e) => {
      if (!state.open) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (!path.includes(els.dock) && !path.includes(els.popover)) setOpen(false);
    });
  };

  const syncRoute = () => {
    const api = getApi();
    if (!api) return;
    ensureUI();
    const previewGroupId = window.__XIAOYA_PREVIEW_SNAPSHOT__?.course?.groupId || '';
    const nextGroupId = previewGroupId || api.parseCourseIdFromUrl(location.pathname);

    if (nextGroupId !== state.groupId) {
      state.groupId = nextGroupId;
      state.snapshot = null;
      state.error = '';
      state.lastResult = null;
      state.activeTab = 'all';
      state.excludedIds.clear();
      if (!nextGroupId) {
        setOpen(false);
        renderBody();
      } else {
        refreshSnapshot();
      }
    } else {
      updateDock();
    }
  };

  const watchRoute = () => {
    lastUrl = location.href;
    const onNav = () => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        syncRoute();
      }
    };
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function pushStatePatched(...args) {
      const ret = origPush.apply(this, args);
      onNav();
      return ret;
    };
    history.replaceState = function replaceStatePatched(...args) {
      const ret = origReplace.apply(this, args);
      onNav();
      return ret;
    };
    window.addEventListener('popstate', onNav);
    setInterval(onNav, URL_WATCH_MS);
  };

  window.__XIAOYA_COURSE_DOWNLOADER__ = {
    syncRoute,
    refresh: refreshSnapshot,
    open: () => setOpen(true),
    close: () => setOpen(false),
    state,
  };

  syncRoute();
  watchRoute();
})();
