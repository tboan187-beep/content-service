export const config = {
  runtime: "edge",
};

const SERVICE_ENDPOINT = (process.env.SERVICE_ENDPOINT || "").replace(/\/$/, "");

const HEADER_FILTER = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

function resolveTarget(url) {
  const pathIndex = url.indexOf("/", 8);

  if (pathIndex === -1) {
    return `${SERVICE_ENDPOINT}/`;
  }

  return `${SERVICE_ENDPOINT}${url.slice(pathIndex)}`;
}

function prepareHeaders(sourceHeaders) {
  const nextHeaders = new Headers();
  let clientAddress = null;

  for (const [key, value] of sourceHeaders.entries()) {
    const normalized = key.toLowerCase();

    if (HEADER_FILTER.has(normalized)) continue;
    if (normalized.startsWith("x-vercel-")) continue;

    if (normalized === "x-real-ip") {
      clientAddress = value;
      continue;
    }

    if (normalized === "x-forwarded-for") {
      if (!clientAddress) {
        clientAddress = value;
      }
      continue;
    }

    nextHeaders.set(key, value);
  }

  if (clientAddress) {
    nextHeaders.set("x-forwarded-for", clientAddress);
  }

  return nextHeaders;
}

export default async function REQUEST_HANDLER(request) {
  if (!SERVICE_ENDPOINT) {
    return new Response("Service unavailable", {
      status: 500,
    });
  }

  try {
    const destination = resolveTarget(request.url);
    const method = request.method;
    const headers = prepareHeaders(request.headers);

    const response = await fetch(destination, {
      method,
      headers,
      body:
        method === "GET" || method === "HEAD"
          ? undefined
          : request.body,
      duplex: "half",
      redirect: "manual",
    });

    return response;
  } catch (error) {
    return new Response("Request failed", {
      status: 502,
    });
  }
}
