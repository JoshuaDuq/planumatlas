window.__planumAssets = window.__planumAssets || {};
(function () {
  var params = new URLSearchParams(location.hash.replace(/^#/, ''));
  // An embedded page downloads nothing until the reader asks for the brain (app/boot.ts). A repeated
  // `embed` is rejected by decodeState, so it decides nothing here either.
  var embed = params.getAll('embed');
  if (embed.length === 1 && embed[0] === '1') return;
  var atlas =
    {
      desikan: 'cortex-desikan.glb',
      'hcp-mmp': 'cortex-hcp-mmp.glb',
      julich: 'cortex-julich.glb',
      schaefer: 'cortex-schaefer.glb',
    }[params.get('atlas')] || 'cortex-destrieux.glb';
  var detail =
    { aseg: 'structures.glb', nextbrain: 'nextbrain.glb', learning: 'learning.glb' }[
      params.get('detail')
    ] || 'learning.glb';
  // The published root (build/site.ts ASSET_BASE), so a missing trailing slash
  // on the page URL cannot send 25 MB at the site root.
  var root = __ASSET_BASE__;
  // Each file's own content version, written in by the build (build/published-files.ts).
  // Keyed by the plain URL, fetched with that version, as `fetchPublished` does.
  var versions = __PUBLISHED_VERSIONS__;
  function start(file, after) {
    var url = new URL(root + file, location.origin).href;
    var request = function () {
      return fetch(url + '?v=' + versions[file], { cache: 'no-cache', priority: 'high' });
    };
    if (!window.__planumAssets[url]) {
      window.__planumAssets[url] = after ? after.then(request, request) : request();
    }
    return window.__planumAssets[url];
  }
  // Each brain publishes its own directory, so which one must be known
  // before anything of it is worth fetching. A link may name it; if not,
  // the index does, and it is small enough to wait for.
  function warm(brain) {
    var models = 'models/' + brain + '/';
    start(models + 'manifest.json');
    // The cortex is drawn on its own as soon as it is in, so the internal anatomy does not share
    // its bandwidth: its request waits for the cortex's last byte (read from a copy; the app reads
    // the original). A failed cortex is the app's to report, and the internal anatomy still starts.
    // The built site serves the cortex in two files. The surface waits for the atlas's own, which is
    // small, so the start leaves the page's styles and scripts as much bandwidth as with one file.
    function whole(file, after) {
      return start(file, after).then(function (response) {
        return response.clone().body.pipeTo(new WritableStream());
      });
    }
    var surface = models + 'cortex-surface.glb';
    var cortex = whole(models + atlas);
    if (surface in versions) cortex = whole(surface, cortex);
    // The teaching set and NextBrain share some of their meshes, in a file of its own on the built site.
    var structures = models + 'shared-structures.bin';
    if (detail !== 'structures.glb' && structures in versions) start(structures, cortex);
    start(models + detail, cortex);
    // The records the panels are built from wait for it too (core/assets/after-cortex.ts).
    window.__planumCortex = cortex.catch(function () {});
  }
  var named = params.get('anatomy');
  var index = start('models/anatomies.json');
  if (named) warm(named);
  else {
    // The app reads the index from this same entry, so it gets the response only once the
    // brain's files have started: it cannot ask for the manifest first and fetch it twice.
    // An index that does not parse, or names no brain, is the app's to report, so the response
    // still goes through.
    window.__planumAssets[new URL(root + 'models/anatomies.json', location.origin).href] =
      index.then(function (response) {
        return response
          .clone()
          .json()
          .then(function (published) {
            warm(published.default);
          })
          .catch(function () {})
          .then(function () {
            return response;
          });
      });
  }
})();
