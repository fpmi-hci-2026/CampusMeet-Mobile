import { test, type Locator, type Page } from "@playwright/test";

/**
 * Page Object Model для экранов мобильного приложения (web-сборка Expo).
 * React Native Web переводит accessibilityRole / accessibilityLabel в ARIA, поэтому локаторы те же,
 * что увидит VoiceOver/TalkBack: роли, подписи, текст. Методы не содержат проверок.
 */
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

abstract class Screen {
  readonly tabs: TabBar;
  constructor(readonly page: Page) {
    this.tabs = new TabBar(page);
  }
  protected step<T>(title: string, body: () => Promise<T>) {
    return test.step(title, body, { box: true });
  }
  heading(name: string | RegExp): Locator {
    return this.page.getByRole("heading", { name });
  }
}

export type Tab = "Афиша" | "Билеты" | "Программа" | "Профиль";

export class TabBar {
  constructor(private readonly page: Page) {}
  tab(name: Tab): Locator {
    return this.page.getByRole("tab", { name, exact: true });
  }
  async open(name: Tab) {
    await this.tab(name).click();
  }
}

export class AfishaScreen extends Screen {
  readonly search = this.page.getByRole("textbox", { name: "Поиск по мероприятиям" });
  readonly onlyAvailable = this.page.getByRole("switch", { name: "Только где можно записаться" });
  readonly count = this.page.getByText(/^Найдено: \d+$/);
  readonly events = this.page.getByRole("link").filter({ hasText: /мест|Регистрация закрыта|Лист ожидания/ });
  readonly empty = this.page.getByText("Ничего не нашлось. Попробуйте другую тему или уберите фильтр.");
  readonly offlineBanner = this.page.getByRole("alert").filter({ hasText: "Нет сети" });

  async open() {
    await this.step("Открыть афишу", () => this.page.goto("/"));
    return this;
  }
  type(label: string): Locator {
    return this.page.getByRole("radio", { name: label, exact: true });
  }
  event(title: string): Locator {
    return this.page.getByRole("link", { name: new RegExp(`^${escape(title)}\\.`) });
  }
  async filterByType(label: string) {
    await this.step(`Формат «${label}»`, () => this.type(label).click());
    return this;
  }
  async find(text: string) {
    await this.step(`Поиск «${text}»`, () => this.search.fill(text));
    return this;
  }
  async openEvent(title: string): Promise<EventScreen> {
    return this.step(`Открыть «${title}»`, async () => {
      await this.event(title).click();
      return new EventScreen(this.page, title);
    });
  }
}

export class EventScreen extends Screen {
  readonly title: Locator;
  readonly register = this.page.getByRole("button", { name: "Записаться", exact: true });
  readonly signInToRegister = this.page.getByRole("button", { name: "Войти и записаться" });
  readonly openTicket = this.page.getByRole("button", { name: "Открыть билет" });
  readonly cancel = this.page.getByRole("button", { name: "Отменить запись" });

  constructor(page: Page, title: string) {
    super(page);
    this.title = page.getByRole("heading", { name: title });
  }
  async signUpFlow(): Promise<ProfileScreen> {
    await this.step("Войти и записаться", () => this.signInToRegister.click());
    return new ProfileScreen(this.page);
  }
  async registerForEvent() {
    await this.step("Записаться", () => this.register.click());
    return this;
  }
  async showTicket(): Promise<PassScreen> {
    await this.step("Открыть билет", () => this.openTicket.click());
    return new PassScreen(this.page);
  }
}

export class ProfileScreen extends Screen {
  readonly name = this.page.getByRole("textbox", { name: "Имя и фамилия" });
  readonly email = this.page.getByRole("textbox", { name: "Email" });
  readonly password = this.page.getByRole("textbox", { name: "Пароль" });
  readonly submitLogin = this.page.getByRole("button", { name: "Войти", exact: true });
  readonly submitRegister = this.page.getByRole("button", { name: "Создать аккаунт" });
  readonly switchToRegister = this.page.getByRole("button", { name: "Нет аккаунта? Зарегистрироваться" });
  readonly logout = this.page.getByRole("button", { name: "Выйти" });
  readonly formError = this.page.getByRole("alert");

  async open() {
    await this.step("Открыть профиль", () => this.page.goto("/profile"));
    return this;
  }
  async login(email: string, password: string) {
    await this.step(`Войти как ${email}`, async () => {
      await this.email.fill(email);
      await this.password.fill(password);
      await this.submitLogin.click();
    });
    return this;
  }
  async signUp(fullName: string, email: string, password: string) {
    await this.step(`Зарегистрироваться как ${email}`, async () => {
      await this.switchToRegister.click();
      await this.name.fill(fullName);
      await this.email.fill(email);
      await this.password.fill(password);
      await this.submitRegister.click();
    });
    return this;
  }
}

export class TicketsScreen extends Screen {
  readonly signInPrompt = this.page.getByText("Войдите, чтобы увидеть свои билеты.");
  readonly empty = this.page.getByText("Билетов пока нет.");

  async open() {
    await this.step("Открыть билеты", () => this.page.goto("/tickets"));
    return this;
  }
  ticket(eventTitle: string): Locator {
    return this.page.getByRole("button", { name: new RegExp(`^${escape(eventTitle)}, `) });
  }
}

export class PassScreen extends Screen {
  qr(eventTitle: string): Locator {
    return this.page.getByRole("img", { name: `QR-код билета на «${eventTitle}»` });
  }
}
