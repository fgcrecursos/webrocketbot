const fs = require('fs');

const code = fs.readFileSync('data.js', 'utf8');
const w = {};
const fn = new Function('window', code);
fn(w);
const SS_PRODUCTS = w.SS_PRODUCTS;

console.log('Productos en data.js:', SS_PRODUCTS.length);

const cases = SS_PRODUCTS.map(p => {
  const presJson = JSON.stringify(p.presentations).replace(/'/g, "''");
  return `      WHEN '${p.id}' THEN elem || '{"presentations": ${presJson}}'::jsonb`;
}).join('\n');

const sql = `-- Actualizacion de precios Somos Setas 29/05/2026
UPDATE ss_store
SET products = (
  SELECT jsonb_agg(
    CASE (elem->>'id')
${cases}
      ELSE elem
    END
  )
  FROM jsonb_array_elements(products) AS elem
)
WHERE id = 1;`;

fs.writeFileSync('update_prices.sql', sql, 'utf8');
console.log('Archivo guardado: update_prices.sql (' + sql.length + ' chars)');
