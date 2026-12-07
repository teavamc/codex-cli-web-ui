#!/usr/bin/env node
/**
 * 站点同源网关：把 codex-web（:3120）挂到 /codex/ 下。
 * - 剥前缀后转发
 * - 改写 HTML 里的绝对资源路径
 * - 给 fetch / XHR / EventSource 打前缀补丁（前端用的是根绝对路径 /api/...）
 */
import http from 'node:http'

const PORT = Number(process.env.CODEX_CLI_WEB_GATEWAY_PORT || 3113)
const UPSTREAM = Number(process.env.CODEX_CLI_WEB_PORT || 3120)
const PREFIX = process.env.CODEX_CLI_WEB_PREFIX || '/codex'

const SHIM = `<script>
(function () {
  var P = '${PREFIX}';
  function fix(u) {
    if (typeof u !== 'string') return u;
    if (u.charAt(0) !== '/') return u;
    if (u === P || u.indexOf(P + '/') === 0) return u;
    return P + u;
  }
  var f = window.fetch;
  if (f) window.fetch = function (input, init) {
    if (typeof input === 'string') input = fix(input);
    else if (input && typeof input.url === 'string') {
      var u = fix(input.url);
      if (u !== input.url) input = new Request(u, input);
    }
    return f.call(this, input, init);
  };
  var XO = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) {
    return XO.apply(this, [m, fix(u)].concat([].slice.call(arguments, 2)));
  };
  var ES = window.EventSource;
  if (ES) {
    window.EventSource = function (u, c) { return new ES(fix(u), c); };
    window.EventSource.prototype = ES.prototype;
  }
})();
</script>`

function rewriteHtml(html) {
  const prefixed = html
    .replace(/((?:src|href|action)=")\/(?!\/)/g, `$1${PREFIX}/`)
    .replace(/(url\()\/(?!\/)/g, `$1${PREFIX}/`)
  return prefixed.includes('<head>') ? prefixed.replace('<head>', `<head>\n${SHIM}`) : SHIM + prefixed
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://gateway')
  if (url.pathname === PREFIX) {
    res.writeHead(301, { Location: `${PREFIX}/${url.search}` })
    return res.end()
  }
  if (!url.pathname.startsWith(`${PREFIX}/`)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end('not found')
  }
  const upstreamPath = url.pathname.slice(PREFIX.length) || '/'
  const headers = { ...req.headers, host: `127.0.0.1:${UPSTREAM}` }
  const upstream = http.request(
    { host: '127.0.0.1', port: UPSTREAM, path: upstreamPath + url.search, method: req.method, headers },
    (up) => {
      const out = { ...up.headers }
      const type = String(out['content-type'] || '')
      if (type.includes('text/html')) {
        const chunks = []
        up.on('data', (c) => chunks.push(c))
        up.on('end', () => {
          const body = Buffer.from(rewriteHtml(Buffer.concat(chunks).toString('utf8')), 'utf8')
          delete out['content-length']
          res.writeHead(up.statusCode || 200, out)
          res.end(body)
        })
        return
      }
      res.writeHead(up.statusCode || 200, out)
      up.pipe(res)
    },
  )
  upstream.on('error', (error) => {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`codex-web 上游不可用：${error.message}`)
  })
  req.pipe(upstream)
})

server.listen(PORT, '127.0.0.1', () => console.log(`[codex-gateway] http://127.0.0.1:${PORT}${PREFIX}/ -> :${UPSTREAM}`))
