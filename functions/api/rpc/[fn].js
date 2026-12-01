import { handleRpcRequest } from '../../../src/backend/core.js';

export async function onRequestPost(context) {
  try {
    const fnName = String(context.params.fn || '');
    const body = await context.request.json().catch(() => ({}));
    const args = Array.isArray(body?.args) ? body.args : [];
    const authHeader = context.request.headers.get('Authorization') || '';

    const out = await handleRpcRequest({
      fnName,
      args,
      authHeader,
      env: context.env
    });

    if (out.error) {
      return Response.json({ error: out.error }, { status: out.status });
    }
    return Response.json({ result: out.result }, { status: out.status });
  } catch (err) {
    console.error('RPC', context.params.fn, err.stack || err.message);
    return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
  }
}
