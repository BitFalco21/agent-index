/** Tool pages have lowercase addresses. Links copied from GitHub often have capitals. */
const { pathname, search } = location;
if (pathname.startsWith('/tools/') && pathname !== pathname.toLowerCase()) location.replace(pathname.toLowerCase() + search);
