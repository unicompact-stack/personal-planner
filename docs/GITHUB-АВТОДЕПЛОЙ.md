# Новый GitHub-репозиторий + авто-деплой (чтобы сайт обновлялся сам)

Цель: после однократной настройки любая правка сайта (`git push`) сама публикуется.

---

## Шаг 1. Завести репозиторий на GitHub
1. Откройте https://github.com → **New repository**.
2. Имя: `personal-planner`. Приватность: на ваш выбор (для публичного демо — Public).
3. **НЕ** добавляйте README/.gitignore — они уже есть в проекте.
4. Нажмите **Create repository** — GitHub покажет адрес вида
   `https://github.com/<логин>/personal-planner.git`.

## Шаг 2. Загрузить проект из этой папки
В терминале из корня `personal-planner`:
```bash
git init
git add -A
git commit -m "Планировщик: приложение, Supabase-схема, напоминания, авто-деплой"
git branch -M main
git remote add origin https://github.com/<логин>/personal-planner.git
git push -u origin main
```
Если GitHub попросит пароль — используйте **Personal Access Token** (Settings →
Developer settings → Tokens), а не пароль аккаунта.

## Шаг 3. Подключить Netlify к репозиторию (авто-деплой при push)
1. https://app.netlify.com → **Add new site → Import an existing project → GitHub**.
2. Выберите репозиторий `personal-planner`.
3. Сборку Netlify возьмёт из `netlify.toml`:
   - **Build command:** `node render/build.cjs`
   - **Publish directory:** `render-public`
   - Если проект в подпапке — укажите **Base directory**.
4. **Deploy site**. Дальше каждый `git push` в `main` пересобирает сайт автоматически.

> Вариант Б (только токены, без импорта): уже готов `.github/workflows/deploy.yml`.
> Достаточно добавить секреты `NETLIFY_AUTH_TOKEN` и `NETLIFY_SITE_ID` —
> и сайт будет публиковаться из GitHub Actions.

## Шаг 4. Секреты (GitHub → Settings → Secrets and variables → Actions)
Добавьте по мере подключения:
- `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID` — для авто-деплоя (`deploy.yml`);
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `VK_TOKEN`, `VK_USER_ID` — для напоминаний (`reminders.yml`).

Секреты вставляйте только в это окно, **не** в файлы и не в чат.

---

## Как это работает «без вашего участия»
```
Вы правите файлы → git push → GitHub Actions / Netlify сами собирают → сайт обновлён
```
Статический сайт на Netlify **не засыпает**, бесплатный тариф без карты.

## Если хотите дублировать на другой сервис
Добавьте второй шаг деплоя в `.github/workflows/deploy.yml` (например, Cloudflare Pages,
Vercel, GitHub Pages) — каждый сервис получает свои секреты. GitHub Actions запускает
все шаги параллельно, поэтому сайт обновится сразу на нескольких площадках.

---

## Проверка после настройки
- [ ] `git push` в `main` запускает Action (вкладка **Actions** в GitHub).
- [ ] Сайт открывается по HTTPS Netlify.
- [ ] `/local-inbox/latest.json` → 404 (личное не публикуется).
- [ ] Правка текста на сайте видна после следующего push.