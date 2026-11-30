import { handleNfDownload } from '../../../src/backend/core.js';

export async function onRequestGet(context) {
  const fileId = String(context.params.fileId || '');
  const url = new URL(context.request.url);
  const queryToken = url.searchParams.get('token') || '';
  const authHeader = context.request.headers.get('Authorization') || '';

  const out = await handleNfDownload({
    fileId,
    queryToken,
    authHeader,
    env: context.env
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
