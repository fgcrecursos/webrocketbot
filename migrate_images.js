// Descarga todas las imágenes de Supabase Storage al repo y genera un SQL
// con el mapeo de URLs viejas → nuevas para actualizar ss_store.
const fs = require("fs");
const path = require("path");
const https = require("https");

const urls = JSON.parse(fs.readFileSync("urls_to_migrate.json", "utf8"));

function download(url, dest) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      const file = fs.createWriteStream(dest);
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
      file.on("error", reject);
    }).on("error", reject);
  });
}

(async () => {
  const mapping = {};
  let ok = 0, fail = 0;
  for (const url of urls) {
    // URL: .../somos-setas/productos/123-abc.png  o  .../somos-setas/banners/123-abc.jpg
    const m = url.match(/\/somos-setas\/(productos|banners)\/([^?]+)$/);
    if (!m) { console.log("SKIP no match:", url); continue; }
    const subfolder = m[1];
    const filename  = m[2];
    const localRel  = `assets/${subfolder}/${filename}`;
    const localAbs  = path.join(__dirname, localRel);
    if (fs.existsSync(localAbs)) {
      console.log("✓ existe:", filename);
      mapping[url] = localRel;
      ok++;
      continue;
    }
    try {
      await download(url, localAbs);
      console.log("⬇ ok:", filename);
      mapping[url] = localRel;
      ok++;
    } catch (e) {
      console.log("✗ FAIL:", filename, e.message);
      fail++;
    }
  }
  fs.writeFileSync("url_mapping.json", JSON.stringify(mapping, null, 2));
  console.log(`\nResultado: ${ok} OK, ${fail} fallidas. Mapping guardado en url_mapping.json`);
})();
