import { expect, test } from "@playwright/test";
import { AfishaScreen, EventScreen, ProfileScreen, TicketsScreen } from "../screens";

/**
 * Мобильное приложение CampusMeet (Expo, web-сборка) на 375×812: афиша, фильтры, офлайн-кеш,
 * вход, запись и QR-пропуск, нижние вкладки. Тест-кейсы M-01…M-12 тест-плана ЛР9.
 */
const API = process.env.API_URL ?? "http://127.0.0.1:8000/api/v1";
const EXPO_LECTURE = "Мобильная разработка на Expo: от идеи до стора";

test.describe("Афиша", () => {
  test("M-01 афиша загружается, счётчик совпадает с числом карточек", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();

    await expect(afisha.heading("Афиша")).toBeVisible();
    await expect(afisha.events.first()).toBeVisible();
    const shown = await afisha.events.count();
    await expect(afisha.count).toHaveText(`Найдено: ${shown}`);
  });

  test("M-02 поиск фильтрует список без обращения к серверу", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await expect(afisha.events.first()).toBeVisible();
    let apiCalls = 0;
    page.on("request", (r) => r.url().startsWith(API) && apiCalls++);

    await afisha.find("expo");

    await expect(afisha.events).toHaveCount(1);
    await expect(afisha.event(EXPO_LECTURE)).toBeVisible();
    expect(apiCalls).toBe(0);
  });

  test("M-03 чип формата выбирается и показывает только хакатоны", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await afisha.filterByType("Хакатон");

    await expect(afisha.type("Хакатон")).toBeChecked();
    await expect(afisha.type("Все")).not.toBeChecked();
    for (const card of await afisha.events.all()) await expect(card).toHaveAccessibleName(/Хакатон, /);
  });

  test("M-04 нет совпадений — пустое состояние", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await afisha.find("такого-точно-нет");

    await expect(afisha.empty).toBeVisible();
    await expect(afisha.count).toHaveText("Найдено: 0");
  });

  test("M-05 переключатель «Только где можно записаться» скрывает закрытую регистрацию", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await expect(afisha.event("Зимний CTF ФПМИ")).toBeVisible();

    await afisha.onlyAvailable.click();
    await expect(afisha.onlyAvailable).toBeChecked();
    await expect(afisha.event("Зимний CTF ФПМИ")).toHaveCount(0);
  });

  test("M-06 офлайн: при недоступном API показываются сохранённые данные и баннер", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await expect(afisha.event(EXPO_LECTURE)).toBeVisible(); // данные попали в кеш устройства

    await page.route(`${API}/**`, (route) => route.abort("internetdisconnected"));
    await page.reload();

    await expect(afisha.offlineBanner).toContainText("Нет сети — показаны сохранённые данные");
    await expect(afisha.event(EXPO_LECTURE)).toBeVisible();
  });
});

test.describe("Аккаунт, запись и пропуск", () => {
  test("M-07 гость: «Билеты» просят войти, карточка мероприятия ведёт на вход", async ({ page }) => {
    const tickets = await new TicketsScreen(page).open();
    await expect(tickets.signInPrompt).toBeVisible();

    const afisha = await new AfishaScreen(page).open();
    const event = await afisha.openEvent(EXPO_LECTURE);
    await expect(event.title).toBeVisible();
    const profile = await event.signUpFlow();
    await expect(profile.heading("Вход")).toBeVisible();
  });

  test("M-08 вход с неверным паролем — сообщение об ошибке", async ({ page }) => {
    const profile = await new ProfileScreen(page).open();
    await profile.login("artem@example.invalid", "wrong-password-1");

    await expect(profile.formError).toContainText("Неверный email или пароль");
    await expect(profile.logout).toHaveCount(0);
  });

  test("M-09 регистрация → запись → QR-пропуск", async ({ page, request }) => {
    const email = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
    const profile = await new ProfileScreen(page).open();
    await profile.signUp("Мобильный Тест", email, "mobile-pass-2026");
    await expect(profile.logout).toBeVisible();

    const afisha = await new AfishaScreen(page).open();
    const event = await afisha.openEvent(EXPO_LECTURE);
    await event.registerForEvent();
    const pass = await event.showTicket();
    await expect(pass.qr(EXPO_LECTURE)).toBeVisible();

    // Очистка через API: отменяем билет, чтобы не занимать место в демо-данных.
    const login = await (await request.post(`${API}/auth/login`, { data: { email, password: "mobile-pass-2026" } })).json();
    const { items } = await (await request.get(`${API}/me/tickets`, { headers: { Authorization: `Bearer ${login.access_token}` } })).json();
    for (const t of items) await request.delete(`${API}/tickets/${t.id}`, { headers: { Authorization: `Bearer ${login.access_token}` } });
  });

  test("M-10 валидация формы регистрации до отправки", async ({ page }) => {
    const profile = await new ProfileScreen(page).open();
    await profile.signUp("Я", "not-an-email", "short");

    await expect(page.getByText("Укажите имя и фамилию")).toBeVisible();
    await expect(page.getByText(/email/i).filter({ hasText: "name@example.com" })).toBeVisible();
    await expect(profile.logout).toHaveCount(0);
  });
});

test.describe("Навигация", () => {
  test("M-11 нижние вкладки: переход и выбранная вкладка", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await expect(afisha.tabs.tab("Афиша")).toHaveAttribute("aria-selected", "true");

    await afisha.tabs.open("Программа");
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(afisha.tabs.tab("Программа")).toHaveAttribute("aria-selected", "true");
    await expect(afisha.tabs.tab("Афиша")).toHaveAttribute("aria-selected", "false");
  });

  test("M-12 тач-цели вкладок и чипов не меньше 44×44, нет горизонтального скролла", async ({ page }) => {
    const afisha = await new AfishaScreen(page).open();
    await expect(afisha.events.first()).toBeVisible();

    for (const target of [afisha.tabs.tab("Афиша"), afisha.tabs.tab("Профиль"), afisha.type("Все"), afisha.type("Лекция")]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test("M-13 карточка мероприятия: заголовок и запись для гостя", async ({ page }) => {
  const event = new EventScreen(page, "День карьеры ФПМИ 2027");
  const afisha = await new AfishaScreen(page).open();
  await afisha.openEvent("День карьеры ФПМИ 2027");

  await expect(event.title).toBeVisible();
  await expect(event.signInToRegister).toBeVisible();
  await expect(event.register).toHaveCount(0);
});
