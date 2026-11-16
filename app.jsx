// =====================================================================
// SOMOS SETAS — App Router
// =====================================================================

// Anclas de la home que se navegan por hash desde el nav y el footer.
const HOME_ANCHORS = ["beneficios", "como-comprar", "filosofia"];

function App() {
  const store = useStore();
  const route = useHashRoute();
  const [cartOpen, setCartOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [cartSummary, setCartSummary] = useState(null);

  // Scroll to top on route change
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [route.raw]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  // "+ Agregar" del catálogo: agrega la primera presentación QUE TENGA STOCK.
  // Si de una presentación no sabemos nada (no está vinculada al inventario) se
  // considera disponible, para no dejar de vender por falta de dato.
  const handleQuickAdd = (product) => {
    const pres = window.presVisibles(product).find((p) => store.stockDe(product.id, p.id) !== 0);
    if (!pres) {
      showToast(`${product.name} está sin stock por el momento`);
      return;
    }
    store.addToCart(product, pres.id, 1);
    showToast(`${product.name} agregado al carrito`);
  };

  // "Finalizar compra" lleva al checkout en página propia (checkout.jsx). Lo
  // que la clienta eligió en el carrito (envío, cupón) arranca precargado.
  const handleCheckout = (summary) => {
    window.MetaPixel?.track("InitiateCheckout", { ...pixelContenidos(store.cart), value: summary.total });
    setCartSummary(summary);
    try {
      const prev = JSON.parse(sessionStorage.getItem("ss_checkout_v1") || "null") || {};
      sessionStorage.setItem("ss_checkout_v1", JSON.stringify({ ...prev,
        deliveryType: summary.deliveryType, couponCode: summary.appliedCode?.code || "", resultado: null }));
    } catch {}
    setCartOpen(false);
    navigate("#/checkout/entrega");
  };

  // ---------- Route resolution ----------
  const parts = route.parts;
  const root = parts[0] || "home";

  // ===== LOADING =====
  if (store.dbLoading) {
    return (
      <div style={{minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, background: "var(--bg)"}}>
        <img src="assets/logo-vertical.png" alt="Somos Setas" style={{height: 90, opacity: 0.7}}/>
        <div style={{width: 36, height: 36, border: "3px solid var(--line-2)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 0.8s linear infinite"}}></div>
      </div>
    );
  }

  // ===== ADMIN ROUTES =====
  if (root === "admin") {
    if (!store.auth) return <AdminLogin/>;
    // Esperamos a saber qué permisos tiene antes de dibujar el panel: si no,
    // el menú aparecería vacío por un instante y parpadearía.
    if (store.meLoading) {
      return (
        <div style={{minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, background: "var(--bg)"}}>
          <img src="assets/logo-vertical.png" alt="Somos Setas" style={{height: 90, opacity: 0.7}}/>
          <div style={{width: 36, height: 36, border: "3px solid var(--line-2)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 0.8s linear infinite"}}></div>
        </div>
      );
    }
    if (!store.me) return <AdminSinAcceso store={store}/>;
    const section = parts[1] || "dashboard";
    return <AdminShell store={store} section={section}/>;
  }

  // ===== CHECKOUT (página propia, sin el header de la tienda) =====
  if (root === "checkout") {
    const paso = ["entrega", "pago", "listo"].includes(parts[1]) ? parts[1] : "entrega";
    return (
      <React.Fragment>
        <CheckoutPage key="checkout" store={store} paso={paso} cartSummary={cartSummary}
          onVolverCarrito={() => { navigate("#/catalogo"); setCartOpen(true); }}/>
        <CartDrawer open={cartOpen} store={store} onClose={() => setCartOpen(false)} onCheckout={handleCheckout}/>
      </React.Fragment>
    );
  }

  // ===== STOREFRONT ROUTES =====
  let page;
  let currentRoute = "home";
  if (root === "home" || !root) {
    page = <HomePage store={store} onQuickAdd={handleQuickAdd}/>;
    currentRoute = "home";
  } else if (root === "catalogo") {
    page = <CatalogPage store={store} onQuickAdd={handleQuickAdd} slug={parts[1]}/>;
    currentRoute = "catalogo";
  } else if (root === "producto") {
    page = <ProductDetailPage store={store} productId={parts[1]} initialPres={parts[2]}/>;
    currentRoute = "catalogo";
  } else if (HOME_ANCHORS.includes(root)) {
    // Secciones de la home a las que se llega por hash (#beneficios, #como-comprar,
    // #filosofia): se dibuja la home y se baja hasta el ancla.
    page = <HomePage store={store} onQuickAdd={handleQuickAdd}/>;
    setTimeout(() => {
      const el = document.getElementById(root);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    currentRoute = "home";
  } else {
    page = <HomePage store={store} onQuickAdd={handleQuickAdd}/>;
  }

  return (
    <React.Fragment>
      <Header store={store} currentRoute={currentRoute} onCartOpen={() => setCartOpen(true)} onSearchOpen={() => setSearchOpen(true)}/>
      <PricingModeBar store={store}/>
      {page}
      <Footer store={store}/>
      {(!store.clientType || store.ctModal) && <ClientTypeModal store={store}/>}
      <CartDrawer open={cartOpen} store={store} onClose={() => setCartOpen(false)} onCheckout={handleCheckout}/>
      <WhatsAppCheckout open={waOpen} store={store} onClose={() => setWaOpen(false)} cartSummary={cartSummary}/>
      <PagoResultado store={store}/>
      <SearchModal open={searchOpen} store={store} onClose={() => setSearchOpen(false)}/>
      {/* Botón flotante de WhatsApp */}
      <a
        href={`https://wa.me/${store.config.whatsapp}`}
        target="_blank"
        rel="noopener"
        aria-label="Contactar por WhatsApp"
        className={"wa-fab" + (cartOpen || waOpen || searchOpen ? " is-hidden" : "")}
      >
        <img src="assets/whatsapp-logo.png" alt="WhatsApp" className="wa-fab-icon"/>
        <span className="wa-fab-label">Chateá con un Representante</span>
      </a>
      <div className={"toast" + (toast ? " is-visible" : "")}>
        <span className="dot-ok"></span>
        {toast}
      </div>
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App/>);
