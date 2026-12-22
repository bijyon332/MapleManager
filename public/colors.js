/* =========================================================
 *  色のトークンを JS から読む（2026-12-22）
 *  色の値は style.css のテーマ maple（--mm-*）だけに書く。HTML に入れる色は var(--mm-…) のまま渡せるが、
 *  canvas（画像の書き出し）と Chart.js は CSS 変数を読めないので、ここで実際の値（#rrggbb）にする。
 *  例: mmColor('accent') → '#6366f1'。使い分けは docs/ui-guide.md の「色用途表」。
 *  index.html と Party Builder の iframe（boss_scheduler.html）の両方で、ほかのスクリプトより先に読む。
 * ========================================================= */
function mmColor(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(`--mm-${name}`).trim();
}
