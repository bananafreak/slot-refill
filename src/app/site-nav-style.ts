// Shared by the React navigation and the standalone product case.
export const SITE_NAV_STYLE = `
.site-nav {
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:14px 24px;
  margin-bottom:32px;
  font-size:14px;
}
body > .site-nav { max-width:1440px; margin-inline:auto; padding:clamp(20px,3vw,40px) max(5vw,20px) 0; }
.site-nav .in { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px 24px; width:100%; max-width:none; }
.site-nav ul { display:flex; flex-wrap:wrap; gap:4px 18px; margin:0; padding:0; list-style:none; }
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
.site-nav a:focus-visible { outline:2px solid var(--nav-tone,var(--med)); outline-offset:4px; }
`;
