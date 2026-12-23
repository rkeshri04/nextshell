/** Answers like a server that is down, without any of the site's own pages. */
export const GET = () => new Response("Service unavailable", { status: 503 });
