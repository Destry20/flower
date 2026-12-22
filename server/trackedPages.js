'use strict';

const fs = require('fs');
const path = require('path');

// Какие адреса считаются "просмотром страницы" в статистике. Раньше засчитывался
// вообще любой GET без расширения файла, из-за чего боты, сканирующие /.env,
// /.git/config и подобное, засоряли статистику вперемешку с реальными визитами.
// Это одно и то же правило для двух счётчиков — серверного (GET страницы,
// db.recordVisit) и "подтверждено браузером" (пинг из браузера, db.recordPageConfirm),
// иначе их нельзя было бы сравнивать.
const REAL_PAGE_RE = /^\/((c|group)\/[A-Za-z0-9]+|birthday-card|love-card|thank-you-card|virtual-bouquet|congrats-card|support-card|just-because-card|sympathy-card|group-card|blog\/?|blog\/en\/?)?$/;

// Статьи блога берём из самой папки public/blog, а не из ручного списка в regex:
// раньше новую статью приходилось дописывать вручную, и две из них так и остались
// вне статистики.
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const BLOG_ARTICLE_PATHS = new Set();
for(const [dir, prefix] of [['blog', '/blog/'], ['blog/en', '/blog/en/']]){
  let files = [];
  try{ files = fs.readdirSync(path.join(PUBLIC_DIR, dir)); }catch(e){ /* папки нет — просто без статей */ }
  for(const f of files){
    if(f.endsWith('.html') && f !== 'index.html') BLOG_ARTICLE_PATHS.add(prefix + f.slice(0, -5));
  }
}

function isTrackedPage(p){
  return typeof p === 'string' && (REAL_PAGE_RE.test(p) || BLOG_ARTICLE_PATHS.has(p));
}

module.exports = { isTrackedPage, REAL_PAGE_RE };
