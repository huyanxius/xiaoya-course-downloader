((root) => {
  const EXPORT_ROOT = '小雅_导出';
  const RESOURCE_TYPE_FOLDER = 1;
  const RESOURCE_TYPE_FILE = 6;
  const RESOURCE_TYPE_TASK = 7;
  const RESOURCE_TYPE_VIDEO = 9;
  // Xiaoya uses 1=disabled / 2=enabled across resource permission flags (del/lock/public/download).
  const DOWNLOAD_ALLOWED_VALUE = 2;
  const DELETED_VALUE = 2;

  const VIDEO_EXTS = new Set([
    'mp4', 'mov', 'avi', 'mkv', 'flv', 'wmv', 'webm', 'm4v', 'ts', 'm3u8', 'rmvb', '3gp',
  ]);
  const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'wma', 'opus']);
  const PPT_EXTS = new Set(['ppt', 'pptx', 'pps', 'ppsx', 'key', 'dps']);
  const PDF_EXTS = new Set(['pdf']);
  const WORD_EXTS = new Set(['doc', 'docx', 'wps', 'rtf', 'odt']);
  const TEXT_EXTS = new Set([
    'txt', 'md', 'markdown', 'xls', 'xlsx', 'csv', 'et', 'epub', 'html', 'htm', 'json', 'xml',
  ]);

  const MIME_TO_EXT = {
    'application/pdf': 'pdf',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'text/plain': 'txt',
    'text/markdown': 'md',
    'text/csv': 'csv',
    'text/html': 'html',
    'application/rtf': 'rtf',
    'application/epub+zip': 'epub',
  };

  const CATEGORY_LABELS = {
    outline: '大纲',
    ppt: 'PPT',
    pdf: 'PDF',
    word: 'Word',
    text: '文本',
  };

  const parseCourseIdFromUrl = (urlOrPath) => {
    const str = String(urlOrPath || '');
    const m = str.match(/\/mycourse\/(\d+)/);
    return m ? m[1] : '';
  };

  const getAccessTokenFromCookie = (cookieStr) => {
    const parts = String(cookieStr || '').split(';');
    for (const raw of parts) {
      const trimmed = raw.trim();
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq);
      if (key === 'HS-prd-access-token' || key.endsWith('access-token')) {
        return decodeURIComponent(trimmed.slice(eq + 1));
      }
    }
    return '';
  };

  const sanitizeSegment = (seg) => {
    const cleaned = String(seg || '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, '')
      .replace(/\.+$/, '');
    return cleaned.slice(0, 100) || '未命名';
  };

  const getExtension = (filename) => {
    const clean = String(filename || '').trim();
    const dot = clean.lastIndexOf('.');
    if (dot <= 0 || dot === clean.length - 1) return '';
    const ext = clean.slice(dot + 1).toLowerCase();
    return /^[a-z0-9]{1,8}$/.test(ext) ? ext : '';
  };

  const ensureFilenameExtension = (name, mimetype, resourceType) => {
    const trimmed = String(name || '未命名文档').trim();
    if (getExtension(trimmed)) return trimmed;
    const mime = String(mimetype || '').toLowerCase().split(';')[0].trim();
    let inferred = MIME_TO_EXT[mime] || '';
    if (!inferred) {
      if (resourceType === 1) inferred = 'pdf';
      else if (resourceType === 2) inferred = 'pptx';
      else if (resourceType === 3) inferred = 'docx';
    }
    return inferred ? `${trimmed}.${inferred}` : trimmed;
  };

  const classifyFile = ({ name = '', type = 0, mimetype = '', resource_type = 0 }) => {
    const mime = String(mimetype || '').toLowerCase();
    const ext = getExtension(name);

    if (
      type === RESOURCE_TYPE_VIDEO ||
      resource_type === 5 ||
      mime.startsWith('video/') ||
      VIDEO_EXTS.has(ext)
    ) {
      return { kind: 'media', category: 'video', label: '视频' };
    }
    if (mime.startsWith('audio/') || AUDIO_EXTS.has(ext)) {
      return { kind: 'media', category: 'audio', label: '音频' };
    }
    if (
      PPT_EXTS.has(ext) ||
      resource_type === 2 ||
      mime.includes('presentation') ||
      mime.includes('powerpoint')
    ) {
      return { kind: 'document', category: 'ppt', label: 'PPT' };
    }
    if (PDF_EXTS.has(ext) || resource_type === 1 || mime === 'application/pdf') {
      return { kind: 'document', category: 'pdf', label: 'PDF' };
    }
    if (
      WORD_EXTS.has(ext) ||
      resource_type === 3 ||
      mime.includes('wordprocessing') ||
      mime === 'application/msword'
    ) {
      return { kind: 'document', category: 'word', label: 'Word' };
    }
    if (
      TEXT_EXTS.has(ext) ||
      mime.startsWith('text/') ||
      mime.includes('spreadsheet') ||
      mime.includes('excel') ||
      mime === 'application/rtf' ||
      mime === 'application/epub+zip'
    ) {
      return { kind: 'document', category: 'text', label: '文本' };
    }
    return { kind: 'other', category: 'other', label: ext ? ext.toUpperCase() : '附件' };
  };

  const isNodeDownloadAllowed = (node) =>
    Boolean(
      node &&
        Number(node.del) !== DELETED_VALUE
    );

  const stripHtml = (html) =>
    String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const parseDraftJsContent = (rawContent) => {
    const textLines = [];
    const attachments = [];
    if (!rawContent) return { text: '', attachments };

    let parsed = null;
    if (typeof rawContent === 'string') {
      const trimmed = rawContent.trim();
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          parsed = null;
        }
      }
      if (!parsed) {
        return { text: stripHtml(trimmed), attachments };
      }
    } else if (typeof rawContent === 'object') {
      parsed = rawContent;
    }

    const blocks = Array.isArray(parsed?.blocks) ? parsed.blocks : [];
    for (const block of blocks) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'atomic' && block.data?.type === 'DISK' && block.data?.data?.quote_id) {
        const disk = block.data.data;
        const name = String(disk.name || '未命名大纲附件').trim();
        const cls = classifyFile({ name, mimetype: disk.mimetype || '' });
        attachments.push({
          name,
          quoteId: String(disk.quote_id),
          kind: cls.kind,
          category: cls.kind === 'document' ? cls.category : cls.kind,
          extLabel: cls.label,
        });
        continue;
      }
      const line = String(block.text || '').trim();
      if (line) textLines.push(line);
    }

    return {
      text: textLines.join('\n\n').trim(),
      attachments,
    };
  };

  const formatDateTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const disambiguateFilename = (dirPath, rawFilename, usedPaths) => {
    const safeName = sanitizeSegment(rawFilename);
    const ext = getExtension(safeName);
    const stem = ext ? safeName.slice(0, -(ext.length + 1)) : safeName;
    const prefix = dirPath ? `${dirPath}/` : '';

    let candidate = `${prefix}${safeName}`;
    let seq = 2;
    while (usedPaths.has(candidate.toLowerCase())) {
      const nextName = ext ? `${stem}_${seq}.${ext}` : `${stem}_${seq}`;
      candidate = `${prefix}${nextName}`;
      seq += 1;
    }
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  };

  const buildResourceTreeData = (nodes, groupId) => {
    const safeNodes = Array.isArray(nodes) ? nodes : [];
    const byId = new Map();
    for (const n of safeNodes) {
      if (n && n.id) byId.set(String(n.id), n);
    }

    const activeNodes = safeNodes
      .filter((n) => n && Number(n.del) !== DELETED_VALUE)
      .sort((a, b) => (Number(a.sort_position) || 0) - (Number(b.sort_position) || 0));

    const getFolderChain = (node) => {
      const segments = [];
      const seen = new Set();
      let curId = node.parent_id ? String(node.parent_id) : '';
      while (curId && !seen.has(curId)) {
        seen.add(curId);
        const parent = byId.get(curId);
        if (!parent) break;
        if (parent.name && parent.name !== 'root' && String(parent.parent_id) !== '1') {
          segments.unshift(sanitizeSegment(parent.name));
        }
        curId = parent.parent_id ? String(parent.parent_id) : '';
      }
      return segments;
    };

    const documents = [];
    const tasks = [];
    let skippedMediaCount = 0;
    let skippedOtherCount = 0;
    const usedRelPaths = new Set();

    for (const node of activeNodes) {
      if (Number(node.type) === RESOURCE_TYPE_FOLDER) continue;

      if (Number(node.type) === RESOURCE_TYPE_TASK || node.is_task) {
        tasks.push({
          id: String(node.id),
          name: String(node.name || '未命名任务').trim(),
          tag: node.tag || '',
          startTime: formatDateTime(node.start_time),
          endTime: formatDateTime(node.end_time),
          folderPath: getFolderChain(node).join(' / '),
        });
        continue;
      }

      const cls = classifyFile(node);
      if (cls.kind === 'media') {
        skippedMediaCount += 1;
        continue;
      }
      if (cls.kind !== 'document') {
        skippedOtherCount += 1;
        continue;
      }
      if (!node.quote_id) continue;

      const folderSegments = getFolderChain(node);
      const displayName = ensureFilenameExtension(node.name, node.mimetype, Number(node.resource_type));
      const folderDisplay = folderSegments.join(' / ') || '根目录';
      const relFolder = folderSegments.length > 0 ? `01_课堂课件/${folderSegments.join('/')}` : '01_课堂课件';
      const relPath = disambiguateFilename(relFolder, displayName, usedRelPaths);
      const downloadable = isNodeDownloadAllowed(node);

      documents.push({
        id: `res_${node.id}`,
        nodeId: String(node.id),
        quoteId: String(node.quote_id),
        source: 'resource',
        name: displayName,
        folderDisplay,
        relPath,
        category: cls.category,
        typeLabel: cls.label,
        downloadable,
        downloadFlag: Number(node.download),
        pageUrl: `https://ccnu.ai-augmented.com/app/jx-web/mycourse/${groupId}/resource/${node.parent_id}/${node.id}`,
      });
    }

    return {
      documents,
      tasks,
      skippedMediaCount,
      skippedOtherCount,
      folderCount: activeNodes.filter((n) => Number(n.type) === RESOURCE_TYPE_FOLDER && n.name !== 'root').length,
    };
  };

  const buildOutlineData = (outlineList) => {
    const sections = [];
    const attachments = [];
    let skippedMediaCount = 0;
    const usedRelPaths = new Set();

    const sorted = (Array.isArray(outlineList) ? outlineList : [])
      .slice()
      .sort((a, b) => (Number(a.sort_position) || 0) - (Number(b.sort_position) || 0));

    for (const sec of sorted) {
      if (!sec) continue;
      const title = String(sec.title || '课程信息').trim();
      const parsed = parseDraftJsContent(sec.content);
      const sectionFiles = [];

      for (const att of parsed.attachments) {
        if (att.kind === 'media') {
          skippedMediaCount += 1;
          continue;
        }
        if (att.kind !== 'document') continue;
        const safeTitle = sanitizeSegment(title);
        const relPath = disambiguateFilename(`00_课程大纲与概况/${safeTitle}`, att.name, usedRelPaths);
        const item = {
          id: `outline_${sec.id}_${att.quoteId}`,
          quoteId: att.quoteId,
          source: 'outline',
          name: att.name,
          folderDisplay: `课程概况 / ${title}`,
          relPath,
          category: 'outline',
          docSubCategory: att.category,
          typeLabel: att.extLabel || '文档',
          downloadable: true,
        };
        attachments.push(item);
        sectionFiles.push(att.name);
      }

      if (parsed.text || sectionFiles.length > 0) {
        sections.push({
          title,
          text: parsed.text,
          files: sectionFiles,
          updatedAt: formatDateTime(sec.updated_at),
        });
      }
    }

    return { sections, attachments, skippedMediaCount };
  };

  const buildAnnouncementData = (rawData) => {
    const list = Array.isArray(rawData?.list)
      ? rawData.list
      : Array.isArray(rawData)
      ? rawData
      : [];
    return list.map((item) => ({
      title: String(item.title || item.msg_title || '课程公告').trim(),
      content: stripHtml(item.content || item.msg_content || item.text || ''),
      createdAt: formatDateTime(item.created_at || item.publish_time || item.send_time),
      author: String(item.creator_name || item.sender_name || '').trim(),
    }));
  };

  const buildCourseMarkdownSummary = (snapshot) => {
    const lines = [];
    const { course, outline, announcements, tasks, documents, skippedMediaCount } = snapshot;
    const downloadableDocs = documents.filter((d) => d.downloadable);
    const restrictedDocs = documents.filter((d) => !d.downloadable);

    lines.push(`# ${course.name}`);
    lines.push('');
    const metaParts = [
      course.teacher ? `教师：${course.teacher}` : '',
      course.term ? `学期：${course.term}` : '',
      course.groupId ? `课程 ID：${course.groupId}` : '',
      `导出时间：${formatDateTime(new Date().toISOString())}`,
    ].filter(Boolean);
    lines.push(metaParts.join(' · '));
    lines.push('');

    if (course.description) {
      lines.push('## 课程简介');
      lines.push('');
      lines.push(course.description);
      lines.push('');
    }

    lines.push('## 资源统计');
    lines.push('');
    lines.push(`- 课程大纲与概况附件：${outline.attachments.length} 份`);
    lines.push(`- 文档课件：${downloadableDocs.length} 份`);
    lines.push(`- 未纳入下载的文档：${restrictedDocs.length} 份`);
    lines.push(`- 自动跳过的视频与音频：${skippedMediaCount} 份`);
    lines.push(`- 课程作业与任务：${tasks.length} 项`);
    lines.push(`- 课程公告：${announcements.length} 条`);
    lines.push('');

    if (outline.sections.length > 0) {
      lines.push('## 课程概况与教学大纲');
      lines.push('');
      for (const sec of outline.sections) {
        lines.push(`### ${sec.title}`);
        lines.push('');
        if (sec.text) {
          lines.push(sec.text);
          lines.push('');
        }
        if (sec.files.length > 0) {
          for (const f of sec.files) {
            lines.push(`- 附件：${f}`);
          }
          lines.push('');
        }
      }
    }

    if (announcements.length > 0) {
      lines.push('## 课程公告');
      lines.push('');
      for (const ann of announcements) {
        const meta = [ann.createdAt, ann.author].filter(Boolean).join(' · ');
        lines.push(`### ${ann.title}${meta ? `（${meta}）` : ''}`);
        lines.push('');
        if (ann.content) {
          lines.push(ann.content);
          lines.push('');
        }
      }
    }

    if (tasks.length > 0) {
      lines.push('## 作业与任务清单');
      lines.push('');
      lines.push('| 任务名称 | 标签 | 开始时间 | 截止时间 | 所属章节 |');
      lines.push('|---|---|---|---|---|');
      for (const t of tasks) {
        lines.push(
          `| ${t.name.replace(/\|/g, '\\|')} | ${t.tag || '-'} | ${t.startTime || '-'} | ${t.endTime || '-'} | ${t.folderPath || '-'} |`
        );
      }
      lines.push('');
    }

    if (outline.attachments.length > 0 || downloadableDocs.length > 0) {
      lines.push('## 可下载文档清单');
      lines.push('');
      for (const item of [...outline.attachments, ...downloadableDocs]) {
        lines.push(`- [${item.typeLabel}] ${item.folderDisplay} / ${item.name} -> \`${item.relPath}\``);
      }
      lines.push('');
    }

    if (restrictedDocs.length > 0) {
      lines.push('## 未纳入下载的文档清单');
      lines.push('');
      lines.push('以下文档未纳入本次下载，可点击链接在线预览：');
      lines.push('');
      for (const item of restrictedDocs) {
        lines.push(`- [${item.typeLabel}] ${item.folderDisplay} / [${item.name}](${item.pageUrl})`);
      }
      lines.push('');
    }

    return lines.join('\n').trim() + '\n';
  };

  const findDeepKey = (obj, key) => {
    if (!obj || typeof obj !== 'object') return null;
    if (obj[key]) return obj[key];
    for (const val of Object.values(obj)) {
      const found = findDeepKey(val, key);
      if (found) return found;
    }
    return null;
  };

  const apiGetJson = async (url, token, fetchImpl = fetch) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchImpl(url, { headers, credentials: 'include' });
    if (!res.ok) {
      throw new Error(`接口请求失败（HTTP ${res.status}）`);
    }
    return res.json();
  };

  const readCourseNameFromDom = () => {
    if (typeof document === 'undefined') return '';
    const candidates = [
      document.querySelector('[class*="courseName"]'),
      document.querySelector('[class*="course-name"]'),
      document.querySelector('[class*="groupName"]'),
      document.querySelector('aside h1, aside h2, header h1'),
    ];
    for (const el of candidates) {
      const txt = (el?.textContent || '').trim();
      if (txt && txt.length >= 2 && txt.length <= 60) return txt;
    }
    const titlePart = String(document.title || '').split('|')[0].trim();
    const genericTitles = new Set(['课程内容', '课程设置', '全部任务', '公告&日志', '小雅·师说', '小雅']);
    if (titlePart && !genericTitles.has(titlePart)) return titlePart;
    return '';
  };

  const fetchCourseSnapshot = async (groupId, opts = {}) => {
    const fetchImpl = opts.fetchImpl || fetch;
    const token = opts.token !== undefined ? opts.token : getAccessTokenFromCookie(document.cookie);
    if (!groupId) throw new Error('未识别到课程编号，请先进入具体课程页面');

    const [groups1, groups2, resourcesRes, outlineRes, annRes] = await Promise.allSettled([
      apiGetJson('/api/jx-iresource/group/student/groups?time_flag=1', token, fetchImpl),
      apiGetJson('/api/jx-iresource/group/student/groups?time_flag=2', token, fetchImpl),
      apiGetJson(`/api/jx-iresource/resource/queryCourseResources/v2?group_id=${groupId}`, token, fetchImpl),
      apiGetJson(`/api/jx-iresource/courseOutline/queryByGroup?group_id=${groupId}`, token, fetchImpl),
      apiGetJson(
        `/api/jx-iresource/message/im/announcement?group_id=${groupId}&page_size=1000&msg_status=0`,
        token,
        fetchImpl
      ),
    ]);

    if (resourcesRes.status !== 'fulfilled' || !resourcesRes.value?.success) {
      throw new Error('未能读取课程资源目录，请确认当前账号已登录小雅');
    }

    const allGroups = [];
    for (const r of [groups1, groups2]) {
      if (r.status === 'fulfilled' && r.value?.data) {
        const list = Array.isArray(r.value.data) ? r.value.data : r.value.data.list || [];
        allGroups.push(...list);
      }
    }
    const matchedGroup = allGroups.find((g) => String(g.id || g.group_id) === String(groupId)) || null;
    const courseName =
      String(matchedGroup?.name || readCourseNameFromDom() || `小雅课程_${groupId}`).trim();

    const tree = buildResourceTreeData(resourcesRes.value.data, groupId);
    const outline =
      outlineRes.status === 'fulfilled' && outlineRes.value?.data
        ? buildOutlineData(outlineRes.value.data)
        : { sections: [], attachments: [], skippedMediaCount: 0 };
    const announcements =
      annRes.status === 'fulfilled' && annRes.value?.data
        ? buildAnnouncementData(annRes.value.data)
        : [];

    const course = {
      groupId: String(groupId),
      name: courseName,
      folderName: sanitizeSegment(courseName),
      teacher: String(matchedGroup?.teacher_name || matchedGroup?.creator_name || '').trim(),
      term: String(matchedGroup?.semester_name || matchedGroup?.term || '').trim(),
      description: stripHtml(matchedGroup?.description || matchedGroup?.intro || ''),
    };

    const allItems = [...outline.attachments, ...tree.documents];

    return {
      course,
      outline,
      announcements,
      tasks: tree.tasks,
      documents: tree.documents,
      allItems,
      skippedMediaCount: tree.skippedMediaCount + outline.skippedMediaCount,
      skippedOtherCount: tree.skippedOtherCount,
      folderCount: tree.folderCount,
    };
  };

  const resolveDownloadUrl = async (item, opts = {}) => {
    if (!item || !item.quoteId) {
      throw new Error('文件缺少资源编号');
    }
    const fetchImpl = opts.fetchImpl || fetch;
    const token = opts.token !== undefined ? opts.token : getAccessTokenFromCookie(document.cookie);
    const endpoint = `/api/jx-oresource/cloud/file_down/${encodeURIComponent(item.quoteId)}/v2?filename=${encodeURIComponent(item.name)}`;
    const json = await apiGetJson(endpoint, token, fetchImpl);
    const url = findDeepKey(json, 'download_url') || findDeepKey(json, 'url');
    if (!url || typeof url !== 'string') {
      throw new Error(json?.message || '平台未返回下载地址');
    }
    return url;
  };

  const api = {
    EXPORT_ROOT,
    DOWNLOAD_ALLOWED_VALUE,
    CATEGORY_LABELS,
    parseCourseIdFromUrl,
    getAccessTokenFromCookie,
    sanitizeSegment,
    getExtension,
    ensureFilenameExtension,
    classifyFile,
    isNodeDownloadAllowed,
    parseDraftJsContent,
    buildResourceTreeData,
    buildOutlineData,
    buildAnnouncementData,
    buildCourseMarkdownSummary,
    fetchCourseSnapshot,
    resolveDownloadUrl,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.__XIAOYA_API__ = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
