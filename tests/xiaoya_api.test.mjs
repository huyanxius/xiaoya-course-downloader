import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../xiaoya_api.js';

test('parseCourseIdFromUrl extracts course id across Xiaoya routes', () => {
  assert.equal(
    api.parseCourseIdFromUrl('https://ccnu.ai-augmented.com/app/jx-web/mycourse/1000000000000000001/home'),
    '1000000000000000001'
  );
  assert.equal(
    api.parseCourseIdFromUrl('/app/jx-web/course_paper/mycourse/1000000000000000001/7060/7061'),
    '1000000000000000001'
  );
  assert.equal(api.parseCourseIdFromUrl('/app/jx-web/mycourse'), '');
});

test('classifyFile includes ppt/pdf/word/text and excludes video/audio', () => {
  assert.equal(api.classifyFile({ name: '第一讲.pptx', type: 6, resource_type: 2 }).category, 'ppt');
  assert.equal(api.classifyFile({ name: '参考书目.pdf', type: 6, resource_type: 1 }).category, 'pdf');
  assert.equal(api.classifyFile({ name: '教学大纲.docx', type: 6, resource_type: 3 }).category, 'word');
  assert.equal(api.classifyFile({ name: '复习提纲.md', type: 6 }).category, 'text');
  assert.equal(api.classifyFile({ name: '课程录屏.mp4', type: 9, mimetype: 'video/mp4' }).kind, 'media');
  assert.equal(api.classifyFile({ name: '课堂录音.m4a', type: 6, mimetype: 'audio/mp4' }).kind, 'media');
  assert.equal(api.ensureFilenameExtension('无后缀课件', '', 2), '无后缀课件.pptx');
});

test('buildResourceTreeData collects all course documents, skips media, and deduplicates filenames', () => {
  const nodes = [
    { id: '10', parent_id: '1', name: 'root', type: 1, del: 1, sort_position: 0 },
    { id: '20', parent_id: '10', name: '第一章 导论', type: 1, del: 1, sort_position: 1 },
    {
      id: '21',
      parent_id: '20',
      name: '课件.pptx',
      type: 6,
      resource_type: 2,
      download: 2,
      del: 1,
      quote_id: 'q21',
      sort_position: 1,
    },
    {
      id: '22',
      parent_id: '20',
      name: '课件.pptx',
      type: 6,
      resource_type: 2,
      download: 2,
      del: 1,
      quote_id: 'q22',
      sort_position: 2,
    },
    {
      id: '23',
      parent_id: '20',
      name: '阅读材料.pdf',
      type: 6,
      resource_type: 1,
      download: 1,
      del: 1,
      quote_id: 'q23',
      sort_position: 3,
    },
    {
      id: '24',
      parent_id: '20',
      name: '录屏.mp4',
      type: 9,
      resource_type: 5,
      mimetype: 'video/mp4',
      download: 2,
      del: 1,
      quote_id: 'q24',
      sort_position: 4,
    },
    {
      id: '25',
      parent_id: '10',
      name: '期末作业',
      type: 7,
      is_task: true,
      tag: '平时作业',
      start_time: '2026-09-02T02:44:28.832Z',
      end_time: '2026-12-31T15:59:59.999Z',
      del: 1,
      sort_position: 5,
    },
  ];

  const tree = api.buildResourceTreeData(nodes, '7054');
  assert.equal(tree.skippedMediaCount, 1);
  assert.equal(tree.tasks.length, 1);
  assert.equal(tree.documents.length, 3);
  assert.equal(tree.documents.filter((d) => d.downloadable).length, 3);
  assert.equal(tree.documents[0].relPath, '01_课堂课件/第一章 导论/课件.pptx');
  assert.equal(tree.documents[1].relPath, '01_课堂课件/第一章 导论/课件_2.pptx');
  assert.equal(tree.documents[2].relPath, '01_课堂课件/第一章 导论/阅读材料.pdf');
});

test('resolveDownloadUrl fetches file download url and throws when missing', async () => {
  const resolved = await api.resolveDownloadUrl(
    {
      source: 'resource',
      quoteId: 'q23',
      name: '阅读材料.pdf',
      downloadable: true,
    },
    {
      token: 't',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ success: true, data: { download_url: 'https://example.com/file.pdf' } }),
      }),
    }
  );
  assert.equal(resolved, 'https://example.com/file.pdf');

  await assert.rejects(
    () =>
      api.resolveDownloadUrl(
        { source: 'resource', quoteId: 'q23', name: '阅读材料.pdf' },
        {
          token: 't',
          fetchImpl: async () => ({ ok: true, json: async () => ({ success: true, data: {} }) }),
        }
      ),
    /平台未返回下载地址/
  );
});

test('buildOutlineData parses Draft.js text and DISK attachments and generates Markdown summary', () => {
  const outline = api.buildOutlineData([
    {
      id: '1',
      title: '课程教学大纲',
      sort_position: 1,
      content: JSON.stringify({
        blocks: [
          { text: '本课程系统讲授核心概念。', type: 'unstyled' },
          {
            text: ' ',
            type: 'atomic',
            data: { type: 'DISK', data: { name: '教学大纲2026.docx', quote_id: 'q100' } },
          },
        ],
      }),
    },
  ]);

  assert.equal(outline.sections.length, 1);
  assert.equal(outline.attachments.length, 1);
  assert.equal(outline.attachments[0].relPath, '00_课程大纲与概况/课程教学大纲/教学大纲2026.docx');

  const md = api.buildCourseMarkdownSummary({
    course: { groupId: '7054', name: '语言学概论', teacher: '张老师', term: '2026秋', description: '' },
    outline,
    announcements: [{ title: '考试通知', content: '第17周随堂考', createdAt: '2026-12-20 10:00', author: '张老师' }],
    tasks: [],
    documents: [
      {
        name: '未纳入.pdf',
        folderDisplay: '第一章',
        typeLabel: 'PDF',
        downloadable: false,
        pageUrl: 'https://ccnu.ai-augmented.com/app/jx-web/mycourse/7054/resource/1/2',
      },
    ],
    skippedMediaCount: 3,
  });

  assert.match(md, /# 语言学概论/);
  assert.match(md, /教学大纲2026\.docx/);
  assert.match(md, /未纳入下载的文档清单/);
  assert.match(md, /自动跳过的视频与音频：3 份/);
});
