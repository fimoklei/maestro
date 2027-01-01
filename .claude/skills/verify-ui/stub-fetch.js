(() => {
  const real = window.fetch.bind(window);
  const refusals = new Map();
  const holds = new Map();
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : input;
    const { pathname } = new URL(url, location.href);
    await holds.get(pathname)?.until;
    const refusal = refusals.get(pathname);
    return refusal === undefined
      ? real(input, init)
      : new Response(JSON.stringify(refusal.body), {
          status: refusal.status,
          headers: { "content-type": "application/json" },
        });
  };
  window.stub = {
    refuse: (pathname, status, body) => {
      refusals.set(pathname, { status, body });
    },
    hold: (pathname) => {
      let release;
      const until = new Promise((resolve) => {
        release = resolve;
      });
      holds.set(pathname, { until, release });
    },
    release: (pathname) => {
      holds.get(pathname)?.release();
      holds.delete(pathname);
    },
    answer: (pathname) => {
      refusals.delete(pathname);
    },
    go: (path) => {
      history.pushState(null, "", path);
      dispatchEvent(new PopStateEvent("popstate"));
    },
  };
  return "stub ready";
})();
