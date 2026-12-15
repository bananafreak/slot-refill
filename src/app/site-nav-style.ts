// Shared by the React navigation and the standalone product case.
export const SITE_NAV_STYLE = `
.site-nav {
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:8px 24px;
  font-size:14px;
}
body > .site-nav {
  position:sticky;
  top:0;
  z-index:6;
  display:flex;
  align-items:center;
  min-height:52px;
  padding:8px max(5vw,16px);
  border-bottom:1px solid var(--line);
  background:var(--bg);
}
.site-nav .in { flex:1; max-width:1080px; margin-inline:auto; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 24px; }
.site-nav ul { display:flex; flex-wrap:wrap; gap:4px 20px; margin:0; padding:0; list-style:none; }
.site-nav li { margin:0; }
.site-nav a { color:var(--ink2); text-decoration:none; }
.site-nav a:hover { color:var(--ink); }
.site-nav .site-nav-home { display:flex; align-items:center; gap:10px; color:var(--ink); font-size:19px; font-weight:600; letter-spacing:-.035em; }
.site-nav-mark { display:grid; place-items:center; width:30px; height:30px; border:1px solid var(--line); border-radius:7px; color:var(--med); }
.site-nav-mark svg { width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
.site-nav-spec { --nav-tone:var(--med); }
.site-nav-demo { --nav-tone:var(--demo,var(--ext)); }
.site-nav-clinic { --nav-tone:var(--clinic,light-dark(#5b4fb0,#a59cf0)); }
.site-nav-simulation { --nav-tone:var(--simulation,light-dark(#2e7d4f,#6cc58f)); }
.site-nav a[aria-current="page"] { color:var(--nav-tone,var(--med)); font-weight:600; }
.site-nav-closed { color:var(--ink2); opacity:.5; cursor:not-allowed; }
.site-nav a:focus-visible { outline:2px solid var(--nav-tone,var(--med)); outline-offset:3px; }
@media(min-width:900px){nav.sec{top:52px}body:has(> .site-nav) {scroll-padding-top:124px}html:has(body > .site-nav){scroll-padding-top:124px}}
@media(max-width:899px){html:has(body > .site-nav){scroll-padding-top:72px}}
@media(max-width:640px){
  .site-nav,.site-nav .in,.site-nav ul{flex-wrap:nowrap}
  .site-nav ul{overflow-x:auto;white-space:nowrap;scrollbar-width:none;padding:4px}
  .site-nav .site-nav-home,.site-nav li{flex-shrink:0;white-space:nowrap}
  .site-nav,.site-nav .in{gap:8px 14px}
  .site-nav ul{gap:4px 12px;padding:4px 2px}
  /* On a phone the mark alone stands for the name, so the four links fit; readers still hear it. */
  .site-nav-name{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
}
@media(max-width:375px){.site-nav{font-size:13px}.site-nav ul{gap:4px 10px}}
`;
