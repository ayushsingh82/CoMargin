export const THEME_KEY = "basket-theme";
export const DEFAULT_THEME = "dark";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark"&&t!=="system")t="${DEFAULT_THEME}";var d=t==="system"?window.matchMedia("${DARK_QUERY}").matches:t==="dark";var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
