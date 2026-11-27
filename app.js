"use strict";

const telegram = window.Telegram?.WebApp;
const inTelegram = Boolean(telegram?.platform && telegram.platform !== "unknown");
const nativeBack = inTelegram && telegram.isVersionAtLeast?.("6.1") !== false
  ? telegram.BackButton
  : undefined;

function byId(id) {
  return document.getElementById(id);
}

const catalogView = byId("catalog-view");
const serviceView = byId("service-view");
const aboutView = byId("about-view");
const contactView = byId("contact-view");
const navLinks = document.querySelectorAll(".bottom-nav a");
const detailTitle = byId("service-title");
const bookingAction = byId("booking-action");
const bookingStatus = byId("booking-status");
const copyContact = byId("copy-contact");
const copyFallback = byId("copy-fallback");
const services = new Map(catalog.services.map((service) => [service.id, service]));
const serviceLinks = new Map();
let currentRoute;

function displayPrice(service) {
  return service.price || "Цена уточняется";
}

function chatUrl(contact) {
  // Accept only a public Telegram username link configured in data.js.
  return /^https:\/\/t\.me\/[a-z][a-z0-9_]{4,31}\/?$/i.test(contact)
    ? contact.replace(/\/$/, "")
    : "";
}

function renderCatalog() {
  const { tutor } = catalog;
  byId("demo-label").hidden = !catalog.demo;
  byId("profile-name").textContent = tutor.name;
  byId("profile-name").hidden = !tutor.name;
  byId("profile-subject").textContent = [tutor.subject, tutor.levels].filter(Boolean).join(" · ");
  byId("profile-description").textContent = tutor.description;

  if (tutor.portrait) {
    const portrait = byId("portrait");
    portrait.alt = tutor.name ? `Портрет репетитора, ${tutor.name}` : "Портрет репетитора";
    portrait.addEventListener("load", () => {
      portrait.hidden = false;
      byId("portrait-placeholder").hidden = true;
    }, { once: true });
    portrait.src = tutor.portrait;
  }

  const list = byId("service-list");
  const template = byId("service-template");
  for (const service of services.values()) {
    const card = template.content.cloneNode(true);
    card.querySelector("h3").textContent = service.title;
    card.querySelector(".card-summary").textContent = service.summary;
    card.querySelector(".card-format").textContent = `${service.format} · ${service.duration}`;
    card.querySelector(".card-price").textContent = displayPrice(service);
    const link = card.querySelector(".details-link");
    link.href = `#service/${service.id}`;
    link.setAttribute("aria-label", `Подробнее о занятии «${service.title}»`);
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.replaceState({ catalogId: service.id, scrollTop: window.scrollY }, "");
      history.pushState({ fromCatalog: true }, "", link.hash);
      syncRoute();
    });
    serviceLinks.set(service.id, link);
    list.append(card);
  }

  if (!services.size) {
    const empty = document.createElement("p");
    empty.textContent = "Услуги скоро появятся.";
    list.append(empty);
  }
}

function configureChatLink(button, contact, draft) {
  const link = new URL(contact);
  link.searchParams.set("text", draft);
  button.href = link.href;
  button.addEventListener("click", (event) => {
    if (!inTelegram || typeof telegram.openTelegramLink !== "function") return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try {
      telegram.openTelegramLink(link.href);
      event.preventDefault();
    } catch {
      // Leave normal link navigation available if the SDK cannot open it.
    }
  });
}

function renderTabs() {
  const { tutor } = catalog;
  byId("about-name").textContent = tutor.name;
  byId("about-name").hidden = !tutor.name;
  byId("about-subject").textContent = [tutor.subject, tutor.levels].filter(Boolean).join(" · ");

  const trial = services.get("trial");
  if (trial) {
    byId("about-trial").hidden = false;
    byId("about-trial-description").textContent = trial.process;
  }

  const contact = chatUrl(tutor.contactUrl);
  if (contact) {
    const link = byId("contact-chat");
    configureChatLink(link, contact, "Здравствуйте! Хочу узнать подробнее о занятиях.");
    link.hidden = false;
    byId("contact-placeholder").hidden = true;
  }
}

function renderBooking(service) {
  const contact = chatUrl(catalog.tutor.contactUrl);
  const draft = `Здравствуйте! Хочу записаться на занятие «${service.title}». Подскажите, пожалуйста, какое время доступно?`;
  const button = document.createElement(contact ? "a" : "button");
  button.id = "book-button";
  button.className = "primary";
  button.textContent = "Записаться";
  bookingAction.replaceChildren(button);
  bookingStatus.textContent = "";
  copyFallback.hidden = true;
  copyContact.hidden = !contact;
  byId("booking-note").textContent = contact
    ? "Откроется чат с репетитором. Время согласуете в переписке."
    : "В рабочей версии время занятия можно будет согласовать в чате с репетитором.";

  if (!contact) {
    button.type = "button";
    button.addEventListener("click", () => {
      bookingStatus.textContent = "Ссылка на чат появится позже.";
    });
    return;
  }

  configureChatLink(button, contact, draft);
  copyContact.onclick = async () => {
    const text = `${contact}\n\n${draft}`;
    try {
      await navigator.clipboard.writeText(text);
      bookingStatus.textContent = "Контакт и сообщение скопированы.";
    } catch {
      copyFallback.value = text;
      copyFallback.hidden = false;
      copyFallback.focus();
      copyFallback.select();
      bookingStatus.textContent = "Скопируйте выделенный текст.";
    }
  };
}

function showService(service) {
  detailTitle.textContent = service.title;
  byId("service-summary").textContent = service.summary;
  byId("service-audience").textContent = service.audience;
  byId("service-process").textContent = service.process;
  byId("service-outcome").textContent = service.outcome;
  byId("service-format").textContent = service.format;
  byId("service-duration").textContent = service.duration;
  byId("service-price").textContent = displayPrice(service);
  renderBooking(service);
}

function syncRoute() {
  const hash = location.hash;
  const match = /^#service\/([a-z0-9-]+)$/.exec(hash);
  const service = (match && services.get(match[1])) || null;
  const tab = hash === "#about" || hash === "#contact" ? hash.slice(1) : "catalog";
  const route = service ? hash : tab;
  if (route === currentRoute) return;
  const initial = currentRoute === undefined;
  currentRoute = route;
  catalogView.hidden = Boolean(service) || tab !== "catalog";
  serviceView.hidden = !service;
  aboutView.hidden = tab !== "about";
  contactView.hidden = tab !== "contact";
  for (const link of navLinks) {
    if (link.hash === `#${tab}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (service) {
    showService(service);
    document.title = `${service.title} — Занятия с репетитором`;
    nativeBack?.show();
    window.scrollTo(0, 0);
    if (!initial) detailTitle.focus({ preventScroll: true });
    return;
  }

  nativeBack?.hide();
  const title = byId(`${tab}-title`);
  document.title = title.textContent;
  const { catalogId, scrollTop = 0 } = history.state || {};
  window.scrollTo(0, tab === "catalog" ? scrollTop : 0);
  const focusTarget = tab === "catalog" && serviceLinks.get(catalogId) || title;
  if (!initial) focusTarget.focus({ preventScroll: true });
}

function goToCatalog() {
  if (serviceView.hidden) return;
  if (history.state?.fromCatalog) {
    history.back();
  } else {
    history.replaceState(null, "", location.pathname + location.search);
    syncRoute();
  }
}

if (inTelegram) document.documentElement.dataset.telegram = "true";
history.scrollRestoration = "manual";
renderCatalog();
renderTabs();
navLinks[0].addEventListener("click", (event) => {
  if (serviceView.hidden || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  goToCatalog();
});
byId("back-link").addEventListener("click", (event) => {
  event.preventDefault();
  goToCatalog();
});
window.addEventListener("popstate", syncRoute);
window.addEventListener("hashchange", syncRoute);
nativeBack?.onClick(goToCatalog);
syncRoute();
if (inTelegram) telegram.ready();
