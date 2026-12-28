/** Makes every shader slightly different on each load, so that a browser that remembers finished ones has to make them all again. Import before anything is drawn. */
{ const n = Math.random() * 1e-4 + 1, P = WebGL2RenderingContext.prototype, was = P.shaderSource;
  P.shaderSource = function (s, src) { const i = src.lastIndexOf('}'), v = /gl_Position/.test(src) && !/FragColor/.test(src); return was.call(this, s, src.slice(0, i) + (v ? `gl_Position.w*=${n.toFixed(9)};` : /gl_FragColor/.test(src) ? `gl_FragColor.r*=${n.toFixed(9)};` : '') + src.slice(i)); }; }
