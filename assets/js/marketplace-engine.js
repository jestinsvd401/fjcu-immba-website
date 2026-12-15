/* Role-based C2C marketplace for the imMBA books and materials desk.
   Shared by the page and by the node checks. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MarketEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const LOW_STOCK = 5;
  const STATUSES = ["waiting_payment", "payment_confirmed", "ready_to_ship", "shipped", "completed"];
  const PAYMENT_METHODS = ["bank_transfer", "cash", "line_pay"];
  const SERVICE_CHARGE = 4;
  const HOME_DELIVERY_CHARGE = 40;
  const CATEGORIES = ["textbooks", "packs", "notes", "stationery", "electronics"];
  const DEMO_PASSWORD = "immba-demo";

  function iso(date) {
    return new Date(date).toISOString();
  }

  function daysBefore(now, days) {
    return iso(new Date(now).getTime() - days * 24 * 60 * 60 * 1000);
  }

  function stockStatus(quantity) {
    if (quantity <= 0) return "out_of_stock";
    if (quantity <= LOW_STOCK) return "low_stock";
    return "in_stock";
  }

  function currentInventory(product) {
    return product.quantity + (product.purchased || 0);
  }

  function cover(title, accent) {
    const label = String(title || "Listing").replace(/[<>&"]/g, "").slice(0, 42);
    const size = label.length > 24 ? 42 : 56;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1060" viewBox="0 0 800 1060"><rect width="800" height="1060" fill="${accent}"/><rect x="46" y="46" width="708" height="968" fill="none" stroke="#fff8e8" stroke-width="8"/><rect x="46" y="46" width="36" height="968" fill="#fff8e8" opacity="0.28"/><text x="430" y="545" text-anchor="middle" fill="#fff8e8" font-family="Georgia, serif" font-size="${size}">${label}</text></svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  function userPublic(user) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: user.roles.slice(),
      shopName: user.shopName || null,
      sellerStatus: user.sellerStatus || null,
      sellerApprovedAt: user.sellerApprovedAt || null,
      suspended: !!user.suspended,
      removedAt: user.removedAt || null,
      platformOwner: !!user.platformOwner,
      address: user.address || null
    };
  }

  function productView(product, seller) {
    return {
      id: product.id,
      name: product.name,
      category: product.category,
      description: product.description,
      price: product.price,
      quantity: product.quantity,
      purchased: product.purchased || 0,
      currentInventory: currentInventory(product),
      stockStatus: stockStatus(product.quantity),
      image: product.image,
      sellerId: product.sellerId,
      sellerName: seller ? seller.name : "",
      shopName: seller ? seller.shopName : "",
      listingStatus: product.listingStatus,
      updatedAt: product.updatedAt
    };
  }

  function findUser(db, id) {
    return db.users.find((user) => user.id === id) || null;
  }

  function findProduct(db, id) {
    return db.products.find((product) => product.id === id) || null;
  }

  function findOrder(db, id) {
    return db.orders.find((order) => order.id === id) || null;
  }

  function sessionActor(db, userId, activeRole) {
    const user = findUser(db, userId);
    if (!user || user.suspended || user.removedAt) return null;
    const role = user.roles.includes(activeRole) ? activeRole : user.roles[0];
    return Object.assign({}, user, { role });
  }

  function attention(order, now) {
    const moment = new Date(now).getTime();
    const flags = [];
    if (order.status === "waiting_payment" && moment - Date.parse(order.createdAt) > WEEK_MS) {
      flags.push("Payment still waiting");
    }
    if (order.status === "shipped") {
      const shipped = (order.timeline || []).find((entry) => entry.status === "shipped");
      const at = shipped ? shipped.at : order.updatedAt;
      if (moment - Date.parse(at) > WEEK_MS) flags.push("Shipped and not closed");
    }
    return {
      incomplete: order.status !== "completed",
      abnormal: flags.length > 0,
      flags
    };
  }

  function orderView(db, order, now) {
    const buyer = findUser(db, order.buyerId);
    const seller = findUser(db, order.sellerId);
    const mark = attention(order, now);
    return {
      id: order.id,
      buyer: buyer
        ? { id: buyer.id, name: buyer.name, email: buyer.email, address: buyer.address || null }
        : { id: order.buyerId, name: "Buyer", email: "", address: null },
      seller: seller
        ? { id: seller.id, name: seller.name, email: seller.email, shopName: seller.shopName || "" }
        : { id: order.sellerId, name: "Seller", email: "", shopName: "" },
      items: order.items.map((item) => {
        const product = findProduct(db, item.productId);
        return Object.assign({}, item, {
          image: item.image || (product && product.image) || ""
        });
      }),
      total: order.total,
      status: order.status,
      paymentStatus: order.paymentStatus,
      prepared: !!order.prepared,
      shipmentNote: order.shipmentNote || "",
      address: order.address,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      completedAt: order.completedAt || null,
      timeline: order.timeline.map((entry) => Object.assign({}, entry)),
      incomplete: mark.incomplete,
      abnormal: mark.abnormal,
      flags: mark.flags
    };
  }

  function log(db, entry) {
    db.activity.unshift(Object.assign({ id: "a" + db.activitySeq++ }, entry));
  }

  function timeline(order, status, actor, note) {
    order.timeline.push({
      status,
      at: order.updatedAt,
      actorId: actor.id,
      actorName: actor.name,
      note
    });
  }

  function createSeed(nowInput) {
    const now = nowInput ? new Date(nowInput) : new Date();
    const at = (days) => daysBefore(now, days);
    const users = [
      {
        id: "u_wei",
        name: "Wei Lin",
        email: "wei.lin@immba.test",
        password: DEMO_PASSWORD,
        roles: ["admin"],
        shopName: null,
        sellerStatus: null,
        suspended: false,
        address: null,
        cart: [],
        createdAt: at(70)
      },
      {
        id: "u_mei",
        name: "Mei Huang",
        email: "mei.huang@immba.test",
        password: DEMO_PASSWORD,
        roles: ["seller", "buyer"],
        shopName: "Mei’s Used Books",
        sellerStatus: "approved",
        suspended: false,
        address: { recipient: "Mei Huang", line1: "LM Building, Fu Jen", city: "New Taipei", region: "Taiwan", postal: "242", country: "Taiwan" },
        cart: [],
        createdAt: at(60)
      },
      {
        id: "u_arun",
        name: "Arun Shah",
        email: "arun.shah@immba.test",
        password: DEMO_PASSWORD,
        roles: ["seller", "buyer"],
        shopName: "Arun Course Packs",
        sellerStatus: "approved",
        suspended: false,
        address: { recipient: "Arun Shah", line1: "Library 2F", city: "New Taipei", region: "Taiwan", postal: "242", country: "Taiwan" },
        cart: [],
        createdAt: at(50)
      },
      {
        id: "u_elena",
        name: "Elena Chen",
        email: "elena.chen@immba.test",
        password: DEMO_PASSWORD,
        roles: ["buyer"],
        shopName: null,
        sellerStatus: null,
        suspended: false,
        address: { recipient: "Elena Chen", line1: "14 Songshan Road", city: "Taipei", region: "Taipei", postal: "105", country: "Taiwan" },
        cart: [],
        createdAt: at(40)
      },
      {
        id: "u_chris",
        name: "Chris Tan",
        email: "chris.tan@immba.test",
        password: DEMO_PASSWORD,
        roles: ["buyer"],
        shopName: null,
        sellerStatus: null,
        suspended: false,
        address: { recipient: "Chris Tan", line1: "88 Zhongzheng Road", city: "New Taipei", region: "Taiwan", postal: "242", country: "Taiwan" },
        cart: [],
        createdAt: at(36)
      },
      {
        id: "u_sam",
        name: "Sam Ortiz",
        email: "sam.ortiz@immba.test",
        password: DEMO_PASSWORD,
        roles: ["seller", "buyer"],
        shopName: "Sam’s Notes",
        sellerStatus: "pending",
        suspended: false,
        address: null,
        cart: [],
        createdAt: at(12)
      },
      {
        id: "u_alex",
        name: "Alex Lin",
        email: "alex.lin@immba.test",
        password: DEMO_PASSWORD,
        roles: ["buyer", "seller"],
        shopName: "Alex’s Desk",
        sellerStatus: "approved",
        suspended: false,
        address: { recipient: "Alex Lin", line1: "Dorm 3, Fu Jen", city: "New Taipei", region: "Taiwan", postal: "242", country: "Taiwan" },
        cart: [],
        createdAt: at(20)
      }
    ];

    function book(id, sellerId, name, category, description, price, quantity, purchased, status, accent, updatedDays, image) {
      return {
        id,
        name,
        category,
        description,
        price,
        quantity,
        purchased,
        image: image || cover(name.en.split(" ").slice(0, 3).join(" "), accent),
        sellerId,
        listingStatus: status,
        updatedAt: at(updatedDays)
      };
    }

    const products = [
      book("p_strategy", "u_mei", { en: "International Business Strategy", zh: "國際企業策略" }, "textbooks", { en: "Used hardcover from the strategy module. Light notes in pencil on the first three chapters.", zh: "策略模組用過的精裝本，前三章有鉛筆註記。" }, 450, 4, 1, "active", "#4c2a6a", 20, "/assets/images/listings/business-strategy.jpg"),
      book("p_accounting", "u_mei", { en: "Financial Accounting", zh: "財務會計" }, "textbooks", { en: "Eighth edition, no writing inside. The companion code has been used.", zh: "第八版，內頁無筆跡。隨書序號已使用。" }, 380, 6, 0, "active", "#7a1f33", 18, "/assets/images/listings/financial-accounting.jpg"),
      book("p_calc", "u_mei", { en: "Casio fx-991ES", zh: "Casio fx-991ES 計算機" }, "electronics", { en: "Scientific calculator allowed in imMBA exams. Battery replaced this term.", zh: "imMBA 考試可使用的工程計算機，本學期已換電池。" }, 650, 2, 1, "active", "#1f4d3a", 8, "/assets/images/listings/casio-fx-991es.jpg"),
      book("p_binding", "u_mei", { en: "Thesis binding kit", zh: "論文裝訂組" }, "stationery", { en: "Covers, spine tape, and a format checklist printout for the library thesis.", zh: "封面、書背膠帶，以及圖書館論文格式檢核表影印。" }, 120, 8, 1, "active", "#8a5a12", 15, "/assets/images/listings/thesis-binding-kit.jpg"),
      book("p_cases", "u_mei", { en: "Strategy case pack", zh: "策略個案講義" }, "packs", { en: "Hidden from the floor until Mei lists it again.", zh: "Mei 再次上架前，市集上看不到。" }, 200, 5, 0, "hidden", "#3d3a48", 6),
      book("p_analytics", "u_arun", { en: "Data Analytics course pack", zh: "資料分析課程講義" }, "packs", { en: "Printed cases and dataset notes from the analytics spotlight course.", zh: "資料分析專題的個案與資料集筆記，紙本。" }, 220, 10, 2, "active", "#243e73", 11),
      book("p_adpd", "u_arun", { en: "AI-ADPD workshop notes", zh: "AI 輔助數位產品開發筆記" }, "notes", { en: "Second-hand studio notes for product framing and the marketplace build.", zh: "產品定位與市集作業的二手工坊筆記。" }, 160, 7, 1, "active", "#b71939", 9),
      book("p_english", "u_arun", { en: "English for Management readings", zh: "管理專業英語讀本" }, "notes", { en: "CEFR B2 discussion packet. None are left on the shelf.", zh: "CEFR B2 討論講義。架上已無存貨。" }, 90, 0, 0, "active", "#5c4a78", 4),
      book("p_briefs", "u_arun", { en: "Partner school briefs", zh: "合作校簡介" }, "packs", { en: "UM-Flint, KEDGE, and IQS overview sheets, already highlighted.", zh: "UM-Flint、KEDGE、IQS 說明，已有畫線。" }, 40, 12, 2, "active", "#0e6b62", 14),
      book("p_alex", "u_alex", { en: "Operations management summary", zh: "營運管理整理" }, "notes", { en: "Alex’s own chapter summary, 28 pages, clean print.", zh: "Alex 自己整理的章節摘要，28 頁，乾淨列印。" }, 80, 3, 0, "active", "#2f1844", 3)
    ];

    function item(productId, quantity) {
      const product = products.find((entry) => entry.id === productId);
      return {
        productId,
        name: product.name,
        category: product.category,
        image: product.image,
        price: product.price,
        quantity
      };
    }

    function makeOrder(id, buyerId, sellerId, productId, quantity, status, createdDays, updatedDays, extra) {
      const buyer = users.find((user) => user.id === buyerId);
      const line = item(productId, quantity);
      const createdAt = at(createdDays);
      const updatedAt = at(updatedDays);
      const order = {
        id,
        buyerId,
        sellerId,
        items: [line],
        total: line.price * quantity,
        status,
        paymentStatus: status === "waiting_payment" ? "waiting" : "received",
        prepared: !!(extra && extra.prepared),
        shipmentNote: (extra && extra.shipmentNote) || "",
        address: Object.assign({}, buyer.address),
        createdAt,
        updatedAt,
        completedAt: status === "completed" ? updatedAt : null,
        timeline: []
      };
      const actorBuyer = { id: buyer.id, name: buyer.name };
      const seller = users.find((user) => user.id === sellerId);
      const actorSeller = { id: seller.id, name: seller.name };
      order.timeline.push({ status: "waiting_payment", at: createdAt, actorId: buyer.id, actorName: buyer.name, note: "Order submitted. Waiting for payment confirmation." });
      if (status !== "waiting_payment") {
        order.timeline.push({ status: "payment_confirmed", at: at(createdDays - 0.4), actorId: seller.id, actorName: seller.name, note: "Payment received." });
      }
      if (["ready_to_ship", "shipped", "completed"].includes(status)) {
        order.timeline.push({ status: "ready_to_ship", at: at(Math.max(updatedDays, createdDays - 0.8)), actorId: seller.id, actorName: seller.name, note: "Moved to ready to ship." });
      }
      if (status === "shipped" || status === "completed") {
        order.timeline.push({ status: "shipped", at: updatedAt, actorId: seller.id, actorName: seller.name, note: order.shipmentNote || "Shipment confirmed." });
      }
      if (status === "completed") {
        order.timeline.push({ status: "completed", at: updatedAt, actorId: buyer.id, actorName: buyer.name, note: "Buyer confirmed the books arrived." });
      }
      return order;
    }

    const orders = [
      makeOrder("MK-18420", "u_elena", "u_mei", "p_strategy", 1, "waiting_payment", 0.2, 0.2),
      makeOrder("MK-18433", "u_elena", "u_arun", "p_analytics", 1, "payment_confirmed", 1, 0.8),
      makeOrder("MK-18441", "u_chris", "u_mei", "p_calc", 1, "ready_to_ship", 2, 1.2, { prepared: false }),
      makeOrder("MK-18455", "u_chris", "u_arun", "p_adpd", 1, "shipped", 4, 3, { prepared: true, shipmentNote: "Left with the program office." }),
      makeOrder("MK-18302", "u_elena", "u_arun", "p_briefs", 2, "completed", 12, 9, { prepared: true, shipmentNote: "Handed over after class." }),
      makeOrder("MK-18140", "u_elena", "u_mei", "p_binding", 1, "shipped", 16, 15, { prepared: true, shipmentNote: "Campus mail." }),
      makeOrder("MK-18110", "u_chris", "u_arun", "p_analytics", 1, "waiting_payment", 16, 16)
    ];

    const activity = [
      { id: "a7", at: at(0.2), type: "order_placed", actorName: "Elena Chen", orderId: "MK-18420", message: { en: "Elena Chen placed order MK-18420 with Mei’s Used Books.", zh: "Elena Chen 向 Mei’s Used Books 送出訂單 MK-18420。" } },
      { id: "a6", at: at(1.2), type: "order_status", actorName: "Mei Huang", orderId: "MK-18441", message: { en: "Mei Huang moved order MK-18441 to Ready to ship.", zh: "Mei Huang 將訂單 MK-18441 改為待出貨。" } },
      { id: "a5", at: at(12), type: "seller_applied", actorName: "Sam Ortiz", message: { en: "Sam Ortiz applied to sell as Sam’s Notes and is waiting for approval.", zh: "Sam Ortiz 以 Sam’s Notes 申請成為賣家，等待核准。" } },
      { id: "a4", at: at(3), type: "order_shipped", actorName: "Arun Shah", orderId: "MK-18455", message: { en: "Arun Shah shipped order MK-18455.", zh: "Arun Shah 已出貨訂單 MK-18455。" } },
      { id: "a3", at: at(9), type: "order_completed", actorName: "Elena Chen", orderId: "MK-18302", message: { en: "Elena Chen completed order MK-18302.", zh: "Elena Chen 完成訂單 MK-18302。" } },
      { id: "a2", at: at(15), type: "order_shipped", actorName: "Mei Huang", orderId: "MK-18140", message: { en: "Mei Huang shipped order MK-18140. The buyer has not closed it.", zh: "Mei Huang 已出貨 MK-18140，買家尚未結案。" } },
      { id: "a1", at: at(16), type: "order_placed", actorName: "Chris Tan", orderId: "MK-18110", message: { en: "Chris Tan placed order MK-18110 with Arun Course Packs. Payment is still waiting.", zh: "Chris Tan 向 Arun Course Packs 送出 MK-18110，付款仍待確認。" } }
    ];

    return {
      version: 1,
      orderSeq: 18455,
      productSeq: 20,
      activitySeq: 8,
      users,
      products,
      orders,
      activity
    };
  }

  function jordanListing(db, product) {
    const seller = findUser(db, product.sellerId);
    if (!seller) return false;
    const email = String(seller.email || "").trim().toLowerCase();
    const name = String(seller.name || "").trim().toLowerCase();
    return email === "jestinsvd@outlook.com" || name === "jordan";
  }

  function listingRank(db, product) {
    const seller = findUser(db, product.sellerId);
    if (jordanListing(db, product)) {
      return { tier: 0, approved: "", sellerId: seller ? seller.id : "" };
    }
    if (seller && seller.sellerStatus === "approved" && seller.sellerApprovedAt) {
      return { tier: 1, approved: String(seller.sellerApprovedAt), sellerId: seller.id };
    }
    return { tier: 2, approved: "", sellerId: seller ? seller.id : "" };
  }

  function publicProducts(db, filters) {
    const query = (filters && filters.q ? String(filters.q) : "").trim().toLowerCase();
    const category = filters && filters.category ? filters.category : "";
    return db.products
      .filter((product) => product.listingStatus === "active")
      .filter((product) => {
        const seller = findUser(db, product.sellerId);
        return !seller || !seller.removedAt;
      })
      .filter((product) => !category || product.category === category)
      .filter((product) => {
        if (!query) return true;
        const seller = findUser(db, product.sellerId);
        const blob = [product.name.en, product.name.zh, product.description.en, product.description.zh, seller && seller.shopName, seller && seller.name]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return blob.includes(query);
      })
      .sort((a, b) => {
        const left = listingRank(db, a);
        const right = listingRank(db, b);
        if (left.tier !== right.tier) return left.tier - right.tier;
        if (left.approved !== right.approved) return right.approved.localeCompare(left.approved);
        if (left.sellerId !== right.sellerId) return left.sellerId.localeCompare(right.sellerId);
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      })
      .map((product) => productView(product, findUser(db, product.sellerId)));
  }

  function requireUser(db, userId, activeRole) {
    const actor = sessionActor(db, userId, activeRole);
    if (!actor) return { ok: false, error: "sign_in" };
    return { ok: true, actor };
  }

  function register(db, input, now) {
    const name = String(input.name || "").trim();
    const email = String(input.email || "").trim().toLowerCase();
    const password = String(input.password || "");
    if (input.role === "admin") return { ok: false, error: "admin_only" };
    const role = input.role === "seller" ? "seller" : "buyer";
    const shopName = String(input.shopName || "").trim();
    if (name.length < 2) return { ok: false, error: "name" };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "email" };
    if (password.length < 4) return { ok: false, error: "password" };
    if (db.users.some((user) => user.email === email)) return { ok: false, error: "taken" };
    if (role === "seller" && shopName.length < 2) return { ok: false, error: "shop" };
    const phone = String(input.phone || "").trim();
    const line1 = String(input.line1 || "").trim();
    const city = String(input.city || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) return { ok: false, error: "phone" };
    if (line1.length < 4 || city.length < 2 || String(input.postal || "").trim().length < 3) return { ok: false, error: "address" };
    const address = {
      recipient: name,
      phone,
      line1,
      city,
      region: String(input.region || "Taiwan").trim() || "Taiwan",
      postal: String(input.postal || "").trim(),
      country: String(input.country || "Taiwan").trim() || "Taiwan"
    };
    db.userSeq = (db.userSeq || 0) + 1;
    const user = {
      id: "u_" + db.userSeq.toString(36) + (now || Date.now()).toString(36),
      name,
      email,
      password,
      roles: role === "seller" ? ["buyer", "seller"] : ["buyer"],
      shopName: role === "seller" ? shopName : null,
      sellerStatus: role === "seller" ? "pending" : null,
      suspended: false,
      address,
      cart: [],
      createdAt: iso(now || Date.now())
    };
    db.users.push(user);
    if (role === "seller") {
      log(db, {
        at: user.createdAt,
        type: "seller_applied",
        actorName: user.name,
        message: {
          en: name + " applied to sell as " + shopName + " and is waiting for approval.",
          zh: name + " 以 " + shopName + " 申請成為賣家，等待核准。"
        }
      });
    }
    return { ok: true, user: userPublic(user), activeRole: role };
  }

  function openingRole(user) {
    if (!user) return "";
    if (user.roles.includes("admin")) return "admin";
    if (user.roles.includes("seller") && (user.sellerStatus === "approved" || user.sellerStatus === "pending")) return "seller";
    if (user.roles.includes("buyer")) return "buyer";
    return user.roles[0] || "";
  }

  function login(db, email, password) {
    const user = db.users.find((entry) => entry.email === String(email || "").trim().toLowerCase());
    if (!user || user.password !== password) return { ok: false, error: "credentials" };
    if (user.suspended || user.removedAt) return { ok: false, error: "suspended" };
    return { ok: true, user: userPublic(user), activeRole: openingRole(user) };
  }

  function productPurchases(db, productId) {
    const rows = [];
    (db.orders || []).forEach((order) => {
      (order.items || []).forEach((item) => {
        if (item.productId !== productId) return;
        const buyer = findUser(db, order.buyerId);
        rows.push({
          orderId: order.id,
          buyerName: buyer ? buyer.name : "Buyer",
          quantity: Number(item.quantity) || 0,
          status: order.status,
          createdAt: order.createdAt
        });
      });
    });
    rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return rows;
  }

  function addToCart(db, userId, activeRole, productId, quantity) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "buyer") return { ok: false, error: "buyer_only" };
    const product = findProduct(db, productId);
    if (!product || product.listingStatus !== "active") return { ok: false, error: "missing" };
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < 1) return { ok: false, error: "quantity" };
    if (qty > product.quantity) return { ok: false, error: "stock" };
    const user = findUser(db, userId);
    const line = user.cart.find((item) => item.productId === productId);
    if (line) line.quantity = qty;
    else user.cart.push({ productId, quantity: qty });
    return { ok: true, cart: cartView(db, user) };
  }

  function setCartQuantity(db, userId, activeRole, productId, quantity) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "buyer") return { ok: false, error: "buyer_only" };
    const user = findUser(db, userId);
    const qty = Math.floor(Number(quantity));
    user.cart = user.cart.filter((item) => item.productId !== productId || qty > 0);
    if (qty > 0) {
      const product = findProduct(db, productId);
      if (!product) return { ok: false, error: "missing" };
      const capped = Math.min(qty, Math.max(product.quantity, 0));
      const line = user.cart.find((item) => item.productId === productId);
      if (line) line.quantity = capped;
      else if (capped > 0) user.cart.push({ productId, quantity: capped });
    }
    return { ok: true, cart: cartView(db, user) };
  }

  function cartView(db, user) {
    const items = [];
    user.cart.forEach((line) => {
      const product = findProduct(db, line.productId);
      if (!product) return;
      const seller = findUser(db, product.sellerId);
      const purchasable = product.listingStatus === "active" && product.quantity > 0;
      const quantity = Math.min(line.quantity, product.quantity);
      items.push({
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
        available: product.quantity,
        purchasable,
        shopName: seller ? seller.shopName : "",
        sellerId: product.sellerId,
        image: product.image,
        lineTotal: product.price * quantity
      });
    });
    const subtotal = items.reduce((sum, item) => sum + (item.purchasable ? item.lineTotal : 0), 0);
    return { items, subtotal };
  }

  function cartQuote(subtotal, delivery) {
    const method = delivery === "pickup" ? "pickup" : delivery === "home" ? "home" : "";
    const goods = Math.max(0, Number(subtotal) || 0);
    const serviceCharge = goods > 0 ? SERVICE_CHARGE : 0;
    const deliveryCharge = goods > 0 && method === "home" ? HOME_DELIVERY_CHARGE : 0;
    return {
      delivery: method,
      subtotal: goods,
      serviceCharge,
      deliveryCharge,
      total: goods + serviceCharge + deliveryCharge
    };
  }

  function placeOrders(db, userId, activeRole, input, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "buyer") return { ok: false, error: "buyer_only" };
    if (!input || input.quantitiesConfirmed !== true) return { ok: false, error: "confirm" };
    const paymentMethod = PAYMENT_METHODS.includes(input.paymentMethod) ? input.paymentMethod : "";
    const paymentReference = String(input.paymentReference || "").trim();
    if (!paymentMethod || paymentReference.length < 2) return { ok: false, error: "payment" };
    const delivery = input.delivery === "pickup" ? "pickup" : input.delivery === "home" ? "home" : "";
    if (!delivery) return { ok: false, error: "delivery" };
    const address = input.address || {};
    const recipient = String(address.recipient || "").trim();
    const line1 = String(address.line1 || "").trim();
    const city = String(address.city || "").trim();
    if (!recipient || !line1 || !city) return { ok: false, error: "address" };
    const user = findUser(db, userId);
    const requested = Array.isArray(input.items) && input.items.length ? input.items : user.cart;
    if (!requested.length) return { ok: false, error: "empty" };
    const groups = new Map();
    for (const line of requested) {
      const product = findProduct(db, line.productId);
      const qty = Math.floor(Number(line.quantity));
      if (!product || product.listingStatus !== "active") return { ok: false, error: "missing" };
      if (!Number.isFinite(qty) || qty < 1) return { ok: false, error: "quantity" };
      if (qty > product.quantity) return { ok: false, error: "stock" };
      if (!groups.has(product.sellerId)) groups.set(product.sellerId, []);
      groups.get(product.sellerId).push({ product, qty });
    }
    const moment = iso(now || Date.now());
    const created = [];
    let chargeOnce = true;
    groups.forEach((lines, sellerId) => {
      const seller = findUser(db, sellerId);
      db.orderSeq += 1;
      const items = lines.map(({ product, qty }) => {
        product.quantity -= qty;
        product.purchased = (product.purchased || 0) + qty;
        product.updatedAt = moment;
        return {
          productId: product.id,
          name: product.name,
          category: product.category,
          image: product.image,
          price: product.price,
          quantity: qty
        };
      });
      const goods = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const fees = chargeOnce ? cartQuote(goods, delivery) : { serviceCharge: 0, deliveryCharge: 0 };
      chargeOnce = false;
      const order = {
        id: "MK-" + db.orderSeq,
        buyerId: user.id,
        sellerId,
        items,
        total: goods + fees.serviceCharge + fees.deliveryCharge,
        status: "waiting_payment",
        paymentStatus: "waiting",
        prepared: false,
        shipmentNote: "",
        address: {
          recipient,
          line1,
          city,
          region: String(address.region || "").trim(),
          postal: String(address.postal || "").trim(),
          country: String(address.country || "Taiwan").trim(),
          phone: String(address.phone || "").trim(),
          paymentMethod,
          paymentReference,
          deliveryMethod: delivery,
          serviceCharge: fees.serviceCharge,
          deliveryCharge: fees.deliveryCharge
        },
        createdAt: moment,
        updatedAt: moment,
        completedAt: null,
        timeline: []
      };
      timeline(order, "waiting_payment", user, "Buyer paid by " + paymentMethod.replaceAll("_", " ") + " (" + paymentReference + "). Waiting for the seller to confirm receipt.");
      db.orders.unshift(order);
      created.push(order);
      log(db, {
        at: moment,
        type: "order_placed",
        actorName: user.name,
        orderId: order.id,
        message: {
          en: user.name + " placed order " + order.id + " with " + (seller.shopName || seller.name) + ".",
          zh: user.name + " 向 " + (seller.shopName || seller.name) + " 送出訂單 " + order.id + "。"
        }
      });
    });
    const bought = new Set(requested.map((line) => line.productId));
    user.cart = user.cart.filter((line) => !bought.has(line.productId));
    user.address = created[0].address;
    return { ok: true, orders: created.map((order) => orderView(db, order, now || Date.now())) };
  }

  function advance(db, userId, activeRole, orderId, action, note, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "seller") return { ok: false, error: "seller_only" };
    if (gate.actor.sellerStatus !== "approved") return { ok: false, error: "not_approved" };
    const order = findOrder(db, orderId);
    if (!order || order.sellerId !== gate.actor.id) return { ok: false, error: "missing" };
    const moment = iso(now || Date.now());
    const seller = gate.actor;
    let type = "order_status";
    let message = {
      en: seller.name + " updated order " + order.id + ".",
      zh: seller.name + " 更新了訂單 " + order.id + "。"
    };
    if (action === "payment_received") {
      if (order.status !== "waiting_payment") return { ok: false, error: "step" };
      order.paymentStatus = "received";
      order.status = "payment_confirmed";
      order.updatedAt = moment;
      timeline(order, "payment_confirmed", seller, "Seller confirmed the payment was received.");
      type = "payment_received";
      message = {
        en: seller.name + " confirmed payment received for order " + order.id + ".",
        zh: seller.name + " 已確認收到訂單 " + order.id + " 的款項。"
      };
    } else if (action === "ready_to_ship" || action === "confirm_shipment") {
      if (order.status !== "payment_confirmed" && order.status !== "ready_to_ship") return { ok: false, error: "step" };
      order.status = "shipped";
      order.prepared = true;
      if (note) order.shipmentNote = String(note).trim();
      order.updatedAt = moment;
      timeline(order, "shipped", seller, order.shipmentNote || "Seller confirmed the shipment.");
      type = "order_shipped";
      message = {
        en: seller.name + " confirmed shipping for order " + order.id + ".",
        zh: seller.name + " 已確認訂單 " + order.id + " 出貨。"
      };
    } else if (action === "prepare") {
      if (order.status !== "ready_to_ship" || order.prepared) return { ok: false, error: "step" };
      order.prepared = true;
      order.updatedAt = moment;
    } else {
      return { ok: false, error: "step" };
    }
    log(db, {
      at: moment,
      type,
      actorName: seller.name,
      orderId: order.id,
      message
    });
    return { ok: true, order: orderView(db, order, now || Date.now()) };
  }

  function completeOrder(db, userId, activeRole, orderId, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "buyer") return { ok: false, error: "buyer_only" };
    const order = findOrder(db, orderId);
    if (!order || order.buyerId !== gate.actor.id) return { ok: false, error: "missing" };
    if (order.status !== "shipped") return { ok: false, error: "step" };
    const moment = iso(now || Date.now());
    order.status = "completed";
    order.completedAt = moment;
    order.updatedAt = moment;
    timeline(order, "completed", gate.actor, "Buyer confirmed the product arrived. The transaction is complete.");
    log(db, {
      at: moment,
      type: "order_completed",
      actorName: gate.actor.name,
      orderId: order.id,
      message: {
        en: gate.actor.name + " confirmed receipt of order " + order.id + ". The transaction is complete.",
        zh: gate.actor.name + " 已確認收到訂單 " + order.id + " 的商品，交易完成。"
      }
    });
    return { ok: true, order: orderView(db, order, now || Date.now()) };
  }

  function sellerProducts(db, userId, activeRole) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "seller") return { ok: false, error: "seller_only" };
    const products = db.products
      .filter((product) => product.sellerId === gate.actor.id && product.listingStatus !== "removed")
      .map((product) => productView(product, gate.actor));
    return { ok: true, products, sellerStatus: gate.actor.sellerStatus, shopName: gate.actor.shopName };
  }

  function saveProduct(db, userId, activeRole, input, productId, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "seller") return { ok: false, error: "seller_only" };
    if (gate.actor.sellerStatus !== "approved") return { ok: false, error: "not_approved" };
    const name = String(input.name || "").trim();
    const description = String(input.description || "").trim();
    const category = CATEGORIES.includes(input.category) ? input.category : "";
    const price = Math.round(Number(input.price));
    const quantity = Math.floor(Number(input.quantity));
    const listingStatus = ["active", "hidden"].includes(input.listingStatus) ? input.listingStatus : "active";
    if (name.length < 2) return { ok: false, error: "name" };
    if (!category) return { ok: false, error: "category" };
    if (description.length < 4) return { ok: false, error: "description" };
    if (!Number.isFinite(price) || price < 0) return { ok: false, error: "price" };
    if (!Number.isFinite(quantity) || quantity < 0) return { ok: false, error: "quantity" };
    let image = String(input.image || "");
    if (image && image.length > 1_900_000) return { ok: false, error: "image" };
    const moment = iso(now || Date.now());
    let product = productId ? findProduct(db, productId) : null;
    if (productId && (!product || product.sellerId !== gate.actor.id || product.listingStatus === "removed")) {
      return { ok: false, error: "missing" };
    }
    if (!product) {
      db.productSeq += 1;
      product = {
        id: "p" + db.productSeq,
        sellerId: gate.actor.id,
        purchased: 0,
        image: image || cover(name, "#4c2a6a")
      };
      db.products.unshift(product);
    } else if (image) {
      product.image = image;
    }
    product.name = { en: name, zh: name };
    product.category = category;
    product.description = { en: description, zh: description };
    product.price = price;
    product.quantity = quantity;
    product.listingStatus = listingStatus;
    product.updatedAt = moment;
    return { ok: true, product: productView(product, gate.actor) };
  }

  function setQuantity(db, userId, activeRole, productId, quantity, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "seller" || gate.actor.sellerStatus !== "approved") return { ok: false, error: "not_approved" };
    const product = findProduct(db, productId);
    if (!product || product.sellerId !== gate.actor.id || product.listingStatus === "removed") return { ok: false, error: "missing" };
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < 0) return { ok: false, error: "quantity" };
    product.quantity = qty;
    product.updatedAt = iso(now || Date.now());
    return { ok: true, product: productView(product, gate.actor) };
  }

  function setVisibility(db, userId, activeRole, productId, action, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "seller" || gate.actor.sellerStatus !== "approved") return { ok: false, error: "not_approved" };
    const product = findProduct(db, productId);
    if (!product || product.sellerId !== gate.actor.id) return { ok: false, error: "missing" };
    if (action === "hide" && product.listingStatus === "active") product.listingStatus = "hidden";
    else if (action === "unhide" && product.listingStatus === "hidden") product.listingStatus = "active";
    else if (action === "remove" && product.listingStatus !== "removed") product.listingStatus = "removed";
    else return { ok: false, error: "step" };
    product.updatedAt = iso(now || Date.now());
    if (action === "hide") {
      log(db, {
        at: product.updatedAt,
        type: "product_hidden",
        actorName: gate.actor.name,
        message: { en: gate.actor.name + " hid " + product.name.en + ".", zh: gate.actor.name + " 隱藏了 " + product.name.zh + "。" }
      });
    }
    return { ok: true, product: productView(product, gate.actor) };
  }

  function inStage(order, stage) {
    const wanted = String(stage || "");
    if (!wanted) return true;
    if (wanted === "shipping" || wanted === "shipped" || wanted === "ready_to_ship") {
      return order.status === "ready_to_ship" || order.status === "shipped";
    }
    if (wanted === "payment_confirmed") return order.status === "payment_confirmed";
    return order.status === wanted;
  }

  function inQueue(order, queue) {
    if (queue === "payments") return order.status === "waiting_payment";
    if (queue === "ship") return order.status === "payment_confirmed" || order.status === "ready_to_ship" || order.status === "shipped";
    return order.status !== "completed";
  }

  function salesSummary(db, sellerId, now) {
    const moment = new Date(now || Date.now());
    const month = moment.getUTCFullYear() + "-" + String(moment.getUTCMonth() + 1).padStart(2, "0");
    const mine = db.orders.filter((order) => order.sellerId === sellerId);
    const completed = mine.filter((order) => order.status === "completed");
    const months = new Map();
    completed.forEach((order) => {
      const key = (order.completedAt || order.updatedAt).slice(0, 7);
      if (!months.has(key)) months.set(key, { month: key, revenue: 0, completedOrders: 0 });
      const bucket = months.get(key);
      bucket.revenue += order.total;
      bucket.completedOrders += 1;
    });
    const monthList = Array.from(months.values()).sort((a, b) => b.month.localeCompare(a.month));
    const pending = mine.filter((order) => order.status === "waiting_payment");
    return {
      month,
      monthLabel: moment.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
      monthlyRevenue: completed.filter((order) => (order.completedAt || "").slice(0, 7) === month).reduce((sum, order) => sum + order.total, 0),
      months: monthList,
      completedOrders: completed.length,
      pendingPayments: pending.length,
      pendingPaymentAmount: pending.reduce((sum, order) => sum + order.total, 0),
      waitingShipment: mine.filter((order) => order.status === "payment_confirmed" || order.status === "ready_to_ship").length,
      completedTotal: completed.reduce((sum, order) => sum + order.total, 0)
    };
  }

  function csvCell(value) {
    const text = value == null ? "" : String(value);
    if (/[",\n]/.test(text)) return '"' + text.replaceAll('"', '""') + '"';
    return text;
  }

  function salesCsv(db, sellerId, status) {
    const wanted = String(status || "").trim();
    const rows = [[
      "Order ID",
      "Buyer",
      "Buyer email",
      "Products",
      "Total amount",
      "Payment status",
      "Transaction status",
      "Order date",
      "Completed at"
    ]];
    db.orders
      .filter((order) => order.sellerId === sellerId && inStage(order, wanted))
      .forEach((order) => {
        const buyer = findUser(db, order.buyerId);
        const products = order.items.map((item) => (item.name.en || item.name) + " x " + item.quantity).join("; ");
        rows.push([
          order.id,
          buyer ? buyer.name : "",
          buyer ? buyer.email : "",
          products,
          order.total.toFixed(2),
          order.paymentStatus,
          order.status,
          order.createdAt,
          order.completedAt || ""
        ]);
      });
    return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
  }

  function adminCsv(db) {
    const rows = [[
      "Order ID",
      "Buyer",
      "Buyer email",
      "Seller",
      "Seller shop",
      "Seller email",
      "Products",
      "Total amount",
      "Payment status",
      "Transaction status",
      "Order date",
      "Completed at"
    ]];
    db.orders.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).forEach((order) => {
      const buyer = findUser(db, order.buyerId);
      const seller = findUser(db, order.sellerId);
      const products = (order.items || []).map((item) => ((item.name && item.name.en) || item.name || "") + " x " + item.quantity).join("; ");
      rows.push([
        order.id,
        buyer ? buyer.name : "",
        buyer ? buyer.email : "",
        seller ? seller.name : "",
        seller ? (seller.shopName || "") : "",
        seller ? seller.email : "",
        products,
        Number(order.total).toFixed(2),
        order.paymentStatus,
        order.status,
        order.createdAt,
        order.completedAt || ""
      ]);
    });
    return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
  }

  function adminOrders(db, filters, now) {
    const query = String((filters && filters.q) || "").trim().toLowerCase();
    const status = filters && filters.status;
    const attentionFilter = filters && filters.attention;
    const from = filters && filters.from;
    const to = filters && filters.to;
    const moment = now || Date.now();
    const orders = db.orders
      .map((order) => orderView(db, order, moment))
      .filter((order) => !status || (status === "shipping" || status === "shipped" || status === "ready_to_ship"
        ? order.status === "ready_to_ship" || order.status === "shipped"
        : order.status === status))
      .filter((order) => !query || order.id.toLowerCase().includes(query))
      .filter((order) => {
        const day = order.createdAt.slice(0, 10);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      })
      .filter((order) => {
        if (attentionFilter === "incomplete") return order.incomplete;
        if (attentionFilter === "abnormal") return order.abnormal;
        return true;
      });
    const counts = {};
    STATUSES.forEach((key) => {
      counts[key] = db.orders.filter((order) => order.status === key).length;
    });
    const all = db.orders.map((order) => orderView(db, order, moment));
    return {
      orders,
      counts,
      volume: db.orders.reduce((sum, order) => sum + order.total, 0),
      incompleteCount: all.filter((order) => order.incomplete).length,
      abnormalCount: all.filter((order) => order.abnormal).length,
      monitorOnly: true,
      retained: true
    };
  }

  function adminUsers(db, actorId, activeRole, targetId, action, now) {
    const gate = requireUser(db, actorId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "admin") return { ok: false, error: "admin_only" };
    if (!targetId) {
      return { ok: true, users: db.users.map(userPublic) };
    }
    const target = findUser(db, targetId);
    if (!target || target.roles.includes("admin")) return { ok: false, error: "locked" };
    const moment = iso(now || Date.now());
    if (action === "approve" && target.sellerStatus === "pending") {
      target.sellerStatus = "approved";
      target.sellerApprovedAt = moment;
      if (!target.roles.includes("seller")) target.roles.push("seller");
      log(db, {
        at: moment,
        type: "seller_approved",
        actorName: gate.actor.name,
        message: { en: gate.actor.name + " approved " + target.shopName + ".", zh: gate.actor.name + " 核准了 " + target.shopName + "。" }
      });
    } else if (action === "suspend" && !target.suspended && !target.removedAt) {
      target.suspended = true;
    } else if (action === "restore" && target.suspended && !target.removedAt) {
      target.suspended = false;
    } else {
      return { ok: false, error: "step" };
    }
    return { ok: true, user: userPublic(target) };
  }

  function removeUser(db, actorId, activeRole, targetId, now) {
    const gate = requireUser(db, actorId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "admin") return { ok: false, error: "admin_only" };
    const target = findUser(db, targetId);
    if (!target || target.roles.includes("admin") || target.platformOwner || target.id === gate.actor.id) {
      return { ok: false, error: "locked" };
    }
    if (target.removedAt) return { ok: false, error: "step" };
    const moment = iso(now || Date.now());
    target.suspended = true;
    target.removedAt = moment;
    target.cart = [];
    db.products.forEach((product) => {
      if (product.sellerId === target.id && product.listingStatus !== "removed") {
        product.listingStatus = "removed";
        product.updatedAt = moment;
      }
    });
    log(db, {
      at: moment,
      type: "user_removed",
      actorName: gate.actor.name,
      message: {
        en: gate.actor.name + " removed " + target.name + " (" + target.email + "). Past transactions stay on record.",
        zh: gate.actor.name + " 已移除 " + target.name + "（" + target.email + "）。過去的交易仍保留。"
      }
    });
    return { ok: true, user: userPublic(target) };
  }

  function applySeller(db, userId, activeRole, shopName, now) {
    const gate = requireUser(db, userId, activeRole);
    if (!gate.ok) return gate;
    if (gate.actor.role !== "buyer") return { ok: false, error: "buyer_only" };
    if (gate.actor.roles.includes("admin")) return { ok: false, error: "locked" };
    if (gate.actor.sellerStatus === "approved" || gate.actor.sellerStatus === "pending") return { ok: false, error: "step" };
    const shop = String(shopName || "").trim();
    if (shop.length < 2) return { ok: false, error: "shop" };
    const user = findUser(db, userId);
    if (!user.roles.includes("buyer")) user.roles.unshift("buyer");
    if (!user.roles.includes("seller")) user.roles.push("seller");
    user.shopName = shop;
    user.sellerStatus = "pending";
    const moment = iso(now || Date.now());
    log(db, {
      at: moment,
      type: "seller_applied",
      actorName: user.name,
      message: {
        en: user.name + " applied to sell as " + shop + " and is waiting for approval.",
        zh: user.name + " 以 " + shop + " 申請成為賣家，等待核准。"
      }
    });
    return { ok: true, user: userPublic(user), activeRole: "buyer" };
  }

  function marketDay(value) {
    if (value == null || value === "") return "";
    const date = value instanceof Date || typeof value === "number" ? new Date(value) : null;
    if (date) {
      if (Number.isNaN(date.getTime())) return "";
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(date);
    }
    const text = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(parsed);
  }

  function marketShift(day, days) {
    const date = new Date(day + "T12:00:00+08:00");
    date.setUTCDate(date.getUTCDate() + days);
    return marketDay(date);
  }

  function marketRange(search, now) {
    const params = new URLSearchParams(search || "");
    const today = marketDay(now || Date.now());
    const customFrom = marketDay(params.get("from"));
    const customTo = marketDay(params.get("to"));
    if (customFrom && customTo && customFrom <= customTo) {
      return { key: "custom", start: customFrom, end: customTo, from: customFrom, to: customTo };
    }
    const allowed = ["7", "30", "90", "365", "all"];
    const key = allowed.includes(params.get("range")) ? params.get("range") : "90";
    if (key === "all") return { key, start: "2000-01-01", end: today, from: "", to: "" };
    return { key, start: marketShift(today, 1 - Number(key)), end: today, from: "", to: "" };
  }

  function marketInRange(value, range) {
    const day = marketDay(value);
    return !!day && day >= range.start && day <= range.end;
  }

  function marketMonths(range) {
    const months = [];
    let year = Number(range.start.slice(0, 4));
    let month = Number(range.start.slice(5, 7));
    const endKey = range.end.slice(0, 7);
    while (months.length < 240) {
      const key = year + "-" + String(month).padStart(2, "0");
      months.push(key);
      if (key >= endKey) break;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    if (months.length > 18) return { months: months.slice(-18), clipped: true };
    return { months, clipped: false };
  }

  function platformFee(order) {
    const address = order && order.address;
    const value = Number(address && address.serviceCharge);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function marketPerson(user) {
    return !!(user && !user.removedAt && !user.platformOwner && !(user.roles || []).includes("admin"));
  }

  function marketDashboard(db, range, now) {
    const moment = now || Date.now();
    const users = (db && db.users) || [];
    const products = (db && db.products) || [];
    const orders = (db && db.orders) || [];
    const activity = (db && db.activity) || [];
    const placed = orders.filter((order) => marketInRange(order.createdAt, range));
    const completed = orders.filter((order) => order.status === "completed" && marketInRange(order.completedAt || order.updatedAt, range));
    const buyers = users.filter((user) => marketPerson(user) && (user.roles || []).includes("buyer") && marketInRange(user.createdAt, range));
    const sellers = users.filter((user) => marketPerson(user) && (user.roles || []).includes("seller") && marketInRange(user.createdAt, range));
    const monthWindow = marketMonths(range);
    const byMonth = monthWindow.months.map((month) => {
      const monthOrders = placed.filter((order) => marketDay(order.createdAt).slice(0, 7) === month);
      return {
        month,
        orders: monthOrders.length,
        income: monthOrders.reduce((sum, order) => sum + platformFee(order), 0)
      };
    });
    const statusOrder = ["waiting_payment", "payment_confirmed", "ready_to_ship", "shipped", "completed"];
    const pie = statusOrder.map((status) => ({
      status,
      value: placed.filter((order) => order.status === status).length
    })).filter((item) => item.value > 0);
    const pendingSellers = users
      .filter((user) => marketPerson(user) && (user.roles || []).includes("seller") && user.sellerStatus === "pending")
      .map((user) => ({ id: user.id, name: user.name, shopName: user.shopName || "" }));
    const stockName = (product) => product.name || "";
    const lowStock = products
      .filter((product) => product.listingStatus === "active" && product.quantity > 0 && product.quantity <= LOW_STOCK)
      .map((product) => ({ id: product.id, name: stockName(product), quantity: product.quantity }));
    const outOfStock = products
      .filter((product) => product.listingStatus === "active" && product.quantity <= 0)
      .map((product) => ({ id: product.id, name: stockName(product), quantity: 0 }));
    const abnormal = orders
      .map((order) => ({ order, mark: attention(order, moment) }))
      .filter((item) => item.mark.abnormal)
      .map((item) => ({ id: item.order.id, flags: item.mark.flags }));
    const resets = new Map();
    activity.slice().sort((a, b) => String(a.at || "").localeCompare(String(b.at || ""))).forEach((entry) => {
      const key = entry.actorName || entry.id;
      if (entry.type === "password_reset_requested") resets.set(key, { name: entry.actorName || "" });
      if (entry.type === "password_changed") resets.delete(key);
    });
    return {
      range,
      clipped: monthWindow.clipped,
      buyers: buyers.length,
      sellers: sellers.length,
      placed: placed.length,
      completed: completed.length,
      income: placed.reduce((sum, order) => sum + platformFee(order), 0),
      volume: placed.reduce((sum, order) => sum + (Number(order.total) || 0), 0),
      months: byMonth,
      pie,
      pendingSellers,
      lowStock,
      outOfStock,
      abnormal,
      passwordResets: Array.from(resets.values())
    };
  }

  return {
    DEMO_PASSWORD,
    WEEK_MS,
    LOW_STOCK,
    STATUSES,
    PAYMENT_METHODS,
    SERVICE_CHARGE,
    HOME_DELIVERY_CHARGE,
    CATEGORIES,
    createSeed,
    stockStatus,
    currentInventory,
    attention,
    publicProducts,
    productView,
    orderView,
    userPublic,
    findUser,
    findProduct,
    findOrder,
    sessionActor,
    register,
    openingRole,
    login,
    productPurchases,
    addToCart,
    setCartQuantity,
    cartView,
    cartQuote,
    placeOrders,
    advance,
    completeOrder,
    sellerProducts,
    saveProduct,
    setQuantity,
    setVisibility,
    inQueue,
    inStage,
    salesSummary,
    salesCsv,
    adminCsv,
    adminOrders,
    marketDay,
    marketRange,
    marketDashboard,
    adminUsers,
    removeUser,
    applySeller
  };
});
