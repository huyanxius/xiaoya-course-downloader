const CONCURRENCY = 3;
const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 1500;
const EARLY_EVENT_TTL_MS = 60000;

const activeJobs = new Map();
const pendingDownloads = new Map();
const earlyStates = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sanitizeSegment = (seg) => {
  const cleaned = String(seg || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .replace(/\.+$/, '');
  return cleaned.slice(0, 120) || 'unnamed';
};

const sanitizeRelativePath = (relPath) =>
  String(relPath || '')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== '.' && s !== '..')
    .map(sanitizeSegment)
    .join('/');

const utf8ToBase64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

const buildDownloadUrl = (item) => {
  if (typeof item.textContent === 'string') {
    const mime = item.mimeType || 'text/markdown;charset=utf-8';
    return `data:${mime};base64,${utf8ToBase64(item.textContent)}`;
  }
  return item.url;
};

const startChromeDownload = (options) =>
  new Promise((resolve, reject) => {
    chrome.downloads.download(options, (downloadId) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (typeof downloadId !== 'number') {
        reject(new Error('未能创建下载任务'));
        return;
      }
      resolve(downloadId);
    });
  });

const searchDownload = (id) =>
  new Promise((resolve) => {
    chrome.downloads.search({ id }, (results) => {
      if (chrome.runtime.lastError || !Array.isArray(results) || results.length === 0) {
        resolve(null);
        return;
      }
      resolve(results[0]);
    });
  });

const settleDownload = (id, state, error) => {
  const entry = pendingDownloads.get(id);
  if (!entry) {
    earlyStates.set(id, { state, error, ts: Date.now() });
    return;
  }
  pendingDownloads.delete(id);
  entry.resolve({ id, state, error });
};

chrome.downloads.onChanged.addListener((delta) => {
  const nextState = delta.state?.current;
  if (nextState === 'complete' || nextState === 'interrupted') {
    settleDownload(delta.id, nextState, delta.error?.current || '');
  }
});

const pruneEarlyStates = () => {
  const cutoff = Date.now() - EARLY_EVENT_TTL_MS;
  for (const [id, info] of earlyStates.entries()) {
    if (info.ts < cutoff) earlyStates.delete(id);
  }
};

const downloadOneOnce = async (item, job) => {
  const filename = sanitizeRelativePath(item.filename);
  if (!filename) throw new Error('无效的目标路径');

  const url = buildDownloadUrl(item);
  if (!url) throw new Error('缺少下载地址');

  const downloadId = await startChromeDownload({
    url,
    filename,
    conflictAction: 'overwrite',
    saveAs: false,
  });

  job.inFlightIds.add(downloadId);

  try {
    const outcome = await new Promise((resolve) => {
      const early = earlyStates.get(downloadId);
      if (early) {
        earlyStates.delete(downloadId);
        resolve({ id: downloadId, state: early.state, error: early.error });
        return;
      }

      pendingDownloads.set(downloadId, { resolve });

      // Tiny files and data URLs may complete before onChanged fires.
      searchDownload(downloadId).then((rec) => {
        if (!rec) return;
        if (rec.state === 'complete' || rec.state === 'interrupted') {
          settleDownload(downloadId, rec.state, rec.error || '');
        }
      });
    });

    if (outcome.state === 'complete') {
      return downloadId;
    }
    const errCode = outcome.error || 'INTERRUPTED';
    const err = new Error(errCode);
    err.code = errCode;
    throw err;
  } finally {
    job.inFlightIds.delete(downloadId);
    pendingDownloads.delete(downloadId);
  }
};

const downloadItemWithRetry = async (item, job) => {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (job.cancelled) {
      throw new Error('USER_CANCELED');
    }
    try {
      return await downloadOneOnce(item, job);
    } catch (err) {
      lastError = err;
      if (job.cancelled || err?.code === 'USER_CANCELED' || err?.message === 'USER_CANCELED') {
        throw err;
      }
      if (attempt < MAX_ATTEMPTS) {
        await sleep(RETRY_BASE_DELAY_MS * attempt);
      }
    }
  }
  throw lastError || new Error('下载失败');
};

const postSafe = (port, msg) => {
  try {
    port.postMessage(msg);
  } catch {
    // Tab navigated or closed while download was active.
  }
};

const runDownloadJob = async (job, port) => {
  pruneEarlyStates();
  const total = job.items.length;
  let cursor = 0;
  let completed = 0;
  let succeeded = 0;
  const failed = [];
  let anchorDownloadId = null;
  let lastDownloadId = null;

  const emitProgress = (currentLabel) => {
    postSafe(port, {
      type: 'PROGRESS',
      jobId: job.jobId,
      total,
      completed,
      succeeded,
      failedCount: failed.length,
      currentLabel: currentLabel || '',
    });
  };

  emitProgress(job.items[0]?.label || '');

  const worker = async () => {
    while (true) {
      if (job.cancelled) return;
      const idx = cursor;
      cursor += 1;
      if (idx >= total) return;

      const item = job.items[idx];
      emitProgress(item.label || item.filename);

      try {
        const downloadId = await downloadItemWithRetry(item, job);
        succeeded += 1;
        lastDownloadId = downloadId;
        if (item.isAnchor && !anchorDownloadId) {
          anchorDownloadId = downloadId;
        }
      } catch (err) {
        if (!job.cancelled) {
          failed.push({
            id: item.id,
            label: item.label || item.filename,
            filename: item.filename,
            error: err?.message || String(err),
          });
        }
      } finally {
        completed += 1;
        emitProgress(item.label || item.filename);
      }
    }
  };

  const workerCount = Math.min(CONCURRENCY, Math.max(1, total));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  activeJobs.delete(job.jobId);
  postSafe(port, {
    type: 'DONE',
    jobId: job.jobId,
    cancelled: job.cancelled,
    total,
    succeeded,
    failed,
    revealDownloadId: anchorDownloadId || lastDownloadId,
  });
};

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'xiaoya-download') return;

  port.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'START_BATCH') {
      const jobId = msg.jobId || `xy_${Date.now()}`;
      const items = Array.isArray(msg.items) ? msg.items : [];
      if (items.length === 0) {
        postSafe(port, {
          type: 'DONE',
          jobId,
          cancelled: false,
          total: 0,
          succeeded: 0,
          failed: [],
          revealDownloadId: null,
        });
        return;
      }
      const job = {
        jobId,
        items,
        cancelled: false,
        inFlightIds: new Set(),
      };
      activeJobs.set(jobId, job);
      runDownloadJob(job, port);
      return;
    }

    if (msg.type === 'CANCEL_BATCH') {
      const job = activeJobs.get(msg.jobId);
      if (!job) return;
      job.cancelled = true;
      for (const id of job.inFlightIds) {
        try {
          chrome.downloads.cancel(id, () => {});
        } catch {}
      }
      return;
    }

    if (msg.type === 'REVEAL_DOWNLOAD' && typeof msg.downloadId === 'number') {
      try {
        chrome.downloads.show(msg.downloadId);
      } catch {}
    }
  });
});
