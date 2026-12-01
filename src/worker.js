import { handleNfDownload, handleRpcRequest } from './backend/core.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/rpc/') && request.method === 'POST') {
      try {
        const fnName = decodeURIComponent(pathname.slice('/api/rpc/'.length));
        const body = await request.json().catch(() => ({}));
        const args = Array.isArray(body?.args) ? body.args : [];
        const authHeader = request.headers.get('Authorization') || '';

        const out = await handleRpcRequest({
          fnName,
          args,
          authHeader,
          env
        });

        if (out.error) {
          return Response.json({ error: out.error }, { status: out.status });
        }
        return Response.json({ result: out.result }, { status: out.status });
      } catch (err) {
        console.error('RPC', pathname, err.stack || err.message);
        return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
      }
    }

    if (pathname.startsWith('/api/nf/') && request.method === 'GET') {
      const fileId = decodeURIComponent(pathname.slice('/api/nf/'.length));
      const queryToken = url.searchParams.get('token') || '';
      const authHeader = request.headers.get('Authorization') || '';

      const out = await handleNfDownload({
        fileId,
        queryToken,
        authHeader,
        env
      });

      if (out.status !== 200) {
        return new Response(out.text, { status: out.status });
      }

      return new Response(out.bytes, {
        status: 200,
        headers: {
          'Content-Type': out.mimeType,
          'Content-Disposition': `inline; filename="${out.fileName}"`,
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }

    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  }
};
