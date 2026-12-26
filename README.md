# BurakoBoard

BurakoBoard is a real-time digital scorekeeper and game manager for the card game **Buraco**, designed for two teams of two players. It replaces pen-and-paper scoring with a live, collaborative web interface where all participants see scores update instantly as each round is entered.

---

## App Summary

BurakoBoard digitises the full lifecycle of a Buraco card-game session: from creating a game, forming teams, assigning and seating players, through to round-by-round draft scoring and automated winner detection. Multiple users can watch and interact with the same game in real time, and the platform supports email/social login, game invitations, and voice-command aliases for hands-free score entry.

---

## App Capabilities & Workflow

### Appearance
Use the theme toggle at the top right to switch between light and dark mode. The choice is saved on the current browser and device.

### Screen Wake Lock
While a game is selected, the app requests a screen wake lock to help keep the display on. This can increase battery use; it is released when the game is deselected or the page is hidden. When returning to the page, the app requests it again.

Wake Lock requires a supported browser and a secure context (HTTPS or localhost). If the browser denies the request or does not support it, a warning appears on the dashboard and in Game Overview. After resolving the issue, switch away from the page and back, or reselect the game, to retry. TV firmware, power-saving settings, or a screensaver may override the request; check the TV settings and test on the target device.

### Game Lifecycle
1. **Create a game** — An authenticated user names the game and sets a target-points threshold. The creator is automatically enrolled as the game owner.
2. **Invite players** — The owner searches for registered users and sends email invitations; recipients accept or ignore invitations from their notification bell.
3. **Build teams** — Up to two teams are added to the game. Each team is given a name and players are assigned to it via seat positions.
4. **Set the initial shuffler** — Before the first round starts, a player is designated as the initial shuffler, establishing turn order.

### Round Scoring
5. **Draft entry** — An authenticated user owning the game opens the round-draft panel and fills in per-team scores using a structured form. The draft is persisted in real time and broadcast to all connected clients via WebSockets, so every viewer sees edits as they happen.
6. **Commit a round** — When the draft is confirmed, the round is finalised, per-team scores are accumulated, and the running totals are updated.
7. **Win detection** — When a team's cumulative score reaches or exceeds the target, the game is closed and the winning team is recorded.
8. **Rematch** — The owner can start a rematch, cloning the team/player setup into a fresh game.

### Base Elements & Scoring Rules
The scoring form is driven by a configurable **base-elements** catalogue (seeded from `BaseElementSeeder`). Each element carries a label, point value, penalty, input type (checkbox, number, etc.), and two behaviour flags:
- `mutually_exclusive` — selecting this element deselects conflicting ones automatically.
- `score_override` — this element's value replaces rather than adds to the accumulated sub-total.

### Real-Time Collaboration
All game-state mutations broadcast Laravel events over **Laravel Reverb** (WebSocket server) and **Pusher JS** on the client. The frontend subscribes to game and round-draft channels so scoreboards, team lists, and drafts stay in sync without polling.

Viewers can double-click or double-tap an active-round scoring input to request the host's attention. Alerts persist across reconnections; the affected team's scoring card and mobile tab glow with the alert beat, and the host taps each red-outlined input to acknowledge it before recording the round. A click, tap, or key press activates the repeating alert sound; browser permissions and device volume affect playback. Alerts are shown when the host opens the game, not as background push notifications.

### Voice Aliases
Each user can register custom voice aliases — a display alias paired with a keyword — to enable voice-command-driven score entry directly from the game board.

Address scoring commands to **Team 1** or **Team 2**, matching the numbered slots in the Teams section. For example, say "add two dirty canastra to team one" or "set burako for team 2". Team names are not used as voice-command targets; "save round" records the round.

### Caching

BurakoBoard caches two hot read paths to avoid redundant database queries on every page mount.

| Cache key       | TTL       | Source                                                                          | Invalidated by                              |
|-----------------|-----------|---------------------------------------------------------------------------------|---------------------------------------------|
| `base_elements` | 24 hours  | `GameRepository::getBaseElements()` and `BurakoGameRepository::getBaseElements()` | `BaseElementSeeder::run()` on each seed     |
| `user_list`     | 5 minutes | `PlayerRepository::getUserList()`                                               | `User::created` Eloquent event (automatic)  |

**`base_elements`** — The scoring catalogue is seeded once and rarely changes. Both repository methods that serve `GET /api/v1/base-elements` wrap their query in `Cache::remember('base_elements', now()->addDay(), ...)`. When `BaseElementSeeder` is re-run (e.g. after updating catalogue entries), it calls `Cache::forget('base_elements')` so the next API request re-fetches from the database.

**`user_list`** — The registered-user list is fetched on every team-creation modal open. `PlayerRepository::getUserList()` caches the result for 5 minutes. The `User` model registers a `booted()` hook that calls `Cache::forget('user_list')` on the `created` event, so newly registered users (via email or OAuth) appear in the invite list within at most one cache cycle.

> **Cache driver recommendation:** for caching to be effective, configure an in-memory store. The `database` driver (the default when `CACHE_STORE` is unset) adds write load to the same database you are trying to offload. Set `CACHE_STORE=redis` in `.env` — Redis is already included in the Docker Compose stack and is a declared prerequisite for the bare-metal track.

### Authentication
- Email/password registration and login via **Laravel Breeze**.
- Social login via **Apple OAuth** (`socialiteproviders/apple`).
- API authentication via **Laravel Sanctum** (token-based for API routes).

---

## Backend Stack

| Technology                     | Version |
|--------------------------------|---------|
| PHP                            |  8.2.30 |
| Laravel Framework              | 12.53.0 |
| MySQL                          |  8.0.32 |
| Laravel Reverb (WebSockets)    |    ^1.8 |
| Laravel Sanctum (API auth)     |    ^4.0 |
| Laravel Socialite              |   ^5.25 |
| Inertia.js (Laravel adapter)   |    ^2.0 |
| Tightenco Ziggy (named routes) |    ^2.0 |
| Pusher PHP Server              |    ^7.2 |
| Socialite Providers – Apple    |    ^5.9 |

### Dev / Testing
| Package                        | Version |
|--------------------------------|---------|
| PHPUnit                        | ^11.5.3 |
| Laravel Pint (code style)      |   ^1.24 |
| Mockery                        |    ^1.6 |
| Faker                          |   ^1.23 |
| Nunomaduro Collision           |    ^8.6 |

---

## Frontend Stack

| Technology                     | Version |
|--------------------------------|---------|
| React                          | ^18.2.0 |
| Inertia.js (React adapter)     |  ^2.0.0 |
| Vite                           |  ^7.0.7 |
| Tailwind CSS                   | ^3.2.1  |
| Headless UI                    | ^2.0.0  |
| Axios                          | ^1.11.0 |
| Laravel Echo                   |  ^2.3.1 |
| Pusher JS                      |  ^8.4.3 |
| Canvas Confetti                |  ^1.9.4 |

### Dev / Testing
| Package                        | Version |
|--------------------------------|---------|
| Vitest                         | ^4.0.18 |
| Testing Library (React)        | ^16.3.2 |
| Testing Library (user-event)   | ^14.6.1 |
| Testing Library (jest-dom)     |  ^6.9.1 |
| jsdom                          | ^24.1.0 |
| @vitejs/plugin-react           |  ^4.2.0 |

---

## Local Installation

### Prerequisites

| Tool                                     | Minimum version | Required for  |
|------------------------------------------|-----------------|---------------|
| Git                                      |       any       |     both      |
| Docker Desktop / Docker Engine + Compose |       v24+      | Docker track  |
| PHP                                      |       8.2       | artisan track |
| Composer                                 |       2.x       | artisan track |
| Node.js                                  |      20 LTS     |     both      |
| MySQL                                    |       8.0       | artisan track |
| Redis                                    |       7.x       | artisan track |

---

### 1 — Common first steps (both tracks)

```bash
# Clone the repository
git clone https://github.com/jagarcell/BurakoBoard.git
cd BurakoBoard

# Copy the environment file
cp .env.example .env
```

---

### 2a — Docker track (Laravel Sail)

The `compose.yaml` orchestrates **MySQL 8.4**, **Redis**, **Laravel Reverb**, **Mailpit** and a **Caddy** reverse-proxy alongside the application container — no local PHP or database install needed.

```bash
# Install PHP dependencies inside a temporary container
docker run --rm -u "$(id -u):$(id -g)" \
  -v "$(pwd):/var/www/html" \
  -w /var/www/html \
  laravelsail/php82-composer:latest \
  composer install --no-interaction --prefer-dist

# Start all services in the background
./vendor/bin/sail up -d

# Generate the application key
./vendor/bin/sail artisan key:generate

# Run migrations and seed the database
./vendor/bin/sail artisan migrate --seed

# Install JS dependencies and start the Vite dev server
./vendor/bin/sail npm install
./vendor/bin/sail npm run dev
```

The app is available at **https://localhost** (Caddy handles TLS).  
Mailpit UI is at **http://localhost:8025**.

> **Caddyfile** — create a `Caddyfile` in the project root with the following content before starting Sail:
> ```
> localhost {
>     tls internal
>     reverse_proxy app:80
> }
> ```

> **Tip:** add `alias sail="./vendor/bin/sail"` to your shell profile to shorten every command to `sail …`.

---

### 2b — Artisan serve track (bare-metal PHP)

#### Install MySQL 8

**macOS (Homebrew)**
```bash
brew install mysql@8.4
brew services start mysql@8.4

# Secure the installation and set a root password
mysql_secure_installation

# Create the application database and user
mysql -u root -p <<'SQL'
CREATE DATABASE burakoboard_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sail'@'localhost' IDENTIFIED BY 'password';
GRANT ALL PRIVILEGES ON burakoboard_db.* TO 'sail'@'localhost';
FLUSH PRIVILEGES;
SQL
```

**Ubuntu / Debian**
```bash
sudo apt update
sudo apt install -y mysql-server
sudo systemctl enable --now mysql

# Secure the installation
sudo mysql_secure_installation

# Create the application database and user
sudo mysql <<'SQL'
CREATE DATABASE burakoboard_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sail'@'localhost' IDENTIFIED BY 'password';
GRANT ALL PRIVILEGES ON burakoboard_db.* TO 'sail'@'localhost';
FLUSH PRIVILEGES;
SQL
```

#### Install Redis 7

**macOS (Homebrew)**
```bash
brew install redis
brew services start redis

# Verify it is running
redis-cli ping   # should return PONG
```

**Ubuntu / Debian**
```bash
sudo apt update
sudo apt install -y redis-server
sudo systemctl enable --now redis-server

# Verify it is running
redis-cli ping   # should return PONG
```

#### Configure `.env` for local services

Update the following values so they point to the local instances instead of the Docker service names:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REVERB_HOST=127.0.0.1
APP_URL=http://localhost:8000
```

#### Start the application

Run each of the following in a **separate terminal**:

```bash
# Terminal 1 — PHP dependencies & app server
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve                    # http://localhost:8000

# Terminal 2 — WebSocket server (Laravel Reverb)
php artisan reverb:start

# Terminal 3 — Queue worker (broadcasting & mail jobs)
php artisan queue:work

# Terminal 4 — Vite dev server (React / Tailwind hot-reload)
npm install
npm run dev
```

---

### 3 — Social Login (OAuth) Configuration

BurakoBoard uses **[Laravel Socialite](https://laravel.com/docs/socialite)** to handle the full
OAuth flow for both providers — redirecting the user to the provider's authorisation page,
exchanging the authorisation code for a user token, and returning the authenticated user back to
the application. Google is supported natively by Socialite; Apple Sign In is added via the
**[socialiteproviders/apple](https://socialiteproviders.com/Apple/)** community driver, which
extends Socialite with Apple's `form_post` callback mechanism and JWT-based client secret
generation. No custom OAuth logic lives in the application — all of it is delegated to these
two packages.

Both providers are optional. If you skip this section only email/password authentication will be
available. When a provider is fully configured, the **Continue with Google** / **Continue with
Apple** buttons appear on the login page automatically.

---

#### Google OAuth

**Portal:** [Google Cloud Console](https://console.cloud.google.com)

1. **Create or select a project**
   Open the [Google Cloud Console](https://console.cloud.google.com), click the project picker at
   the top of the page, and either select an existing project or click **New Project**.

2. **Enable the Google Identity API**
   Go to **APIs & Services → Library**, search for **"Google Identity"** (also listed as
   "Google Sign-In" or "People API" in older accounts) and click **Enable**.

3. **Configure the OAuth consent screen**
   Navigate to **APIs & Services → OAuth consent screen**:
   - User type: **External** (allows any Google account during testing).
   - Fill in the required fields (app name, support email, developer email).
   - Under **Test users**, add your own Gmail address so you can log in before publishing.

4. **Create OAuth credentials**
   Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: any label (e.g., `BurakoBoard Dev`)
   - **Authorised redirect URIs** — add your callback URL(s) exactly:
     ```
     http://localhost:8000/auth/google/callback   # bare-metal / artisan serve
     https://localhost/auth/google/callback        # Docker / Sail (Caddy TLS)
     ```

5. **Copy the credentials**
   After creation the console displays your **Client ID** and **Client Secret**. Copy both.

6. **Set the `.env` variables**
   ```dotenv
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI="${APP_URL}/auth/google/callback"
   ```

> **Note:** the redirect URI in `.env` must exactly match one of the URIs registered in the
> console (including scheme and trailing path). A mismatch returns a `redirect_uri_mismatch` error.

---

#### Apple Sign In

**Portal:** [Apple Developer Portal](https://developer.apple.com/account)

> **Prerequisite:** you must be enrolled in the
> [Apple Developer Program](https://developer.apple.com/programs/) (USD 99/year).
> Sign In with Apple cannot be tested without an active paid membership.

1. **Register an App ID** *(skip if you already have one)*
   - Go to **Certificates, IDs & Profiles → Identifiers → +**.
   - Select **App IDs → App**, provide a description and a reverse-DNS bundle ID
     (e.g., `com.yourcompany.burakoboard`).
   - Under **Capabilities**, enable **Sign In with Apple** → **Save**.

2. **Create a Services ID** *(this is the web OAuth client)*
   - Go to **Identifiers → +**, choose **Services IDs**.
   - Description: any label; Identifier: a unique reverse-DNS string, e.g.,
     `com.yourcompany.burakoboard.web`. **This identifier becomes `APPLE_CLIENT_ID`.**
   - Enable **Sign In with Apple**, click **Configure**:
     - Primary App ID: link it to the App ID created in step 1.
     - **Return URLs** — add your callback URL exactly:
       ```
       https://your-domain.com/auth/apple/callback
       ```
       > **Important:** Apple requires an **HTTPS** callback URL with a real, publicly reachable
       > domain even for local development. Use a tunnelling tool such as
       > [ngrok](https://ngrok.com) or [Expose](https://expose.dev) to get a public HTTPS URL
       > that forwards to your local server, then register that URL here and set it as `APP_URL`
       > in your `.env`.
   - Save the Services ID.

3. **Create a private key**
   - Go to **Keys → +**, give it a name, enable **Sign In with Apple**, click **Configure** and
     select your App ID.
   - Register the key, then **download the `.p8` file immediately** — Apple only allows one
     download per key.
   - Note the **Key ID** (10-character alphanumeric string). **This becomes `APPLE_KEY_ID`.**

4. **Find your Team ID**
   - Click your account name at the top-right of the developer portal and open the
     **Membership** page.
   - Your **Team ID** (10-character alphanumeric string) is shown there.
     **This becomes `APPLE_TEAM_ID`.**

5. **Set the `.env` variables**
   ```dotenv
   APPLE_CLIENT_ID=com.yourcompany.burakoboard.web   # Services ID from step 2
   APPLE_TEAM_ID=ABCDE12345                           # 10-char team ID from step 4
   APPLE_KEY_ID=XYZ1234567                            # 10-char key ID from step 3
   APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIGT...\n-----END PRIVATE KEY-----"
   APPLE_REDIRECT_URI="${APP_URL}/auth/apple/callback"
   APPLE_CLIENT_SECRET=                               # left blank — auto-generated by the package
   ```

   **Formatting `APPLE_PRIVATE_KEY`:** open the downloaded `.p8` file in a text editor, then
   replace every line break with a literal `\n` and wrap the whole string in **double quotes**.
   The resulting value should look like:
   ```dotenv
   APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIGTAgEAMBMGByqGSM49AgEG...\n-----END PRIVATE KEY-----"
   ```

> **How the callback works:** Apple sends the Sign In callback as an HTTP **POST**
> (`response_mode=form_post`), not a GET redirect. BurakoBoard already:
> - registers the callback route as `POST /auth/apple/callback`, and
> - excludes that path from CSRF verification (`bootstrap/app.php`).
>
> No extra server configuration is needed on your end.

---

### Running the test suites

```bash
# PHP (PHPUnit)
./vendor/bin/sail artisan test          # Docker
php artisan test                        # bare-metal

# JavaScript (Vitest)
./vendor/bin/sail npm run test          # Docker
npm run test                            # bare-metal
```

---

<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

<p align="center">
<a href="https://github.com/laravel/framework/actions"><img src="https://github.com/laravel/framework/workflows/tests/badge.svg" alt="Build Status"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/dt/laravel/framework" alt="Total Downloads"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/v/laravel/framework" alt="Latest Stable Version"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/l/laravel/framework" alt="License"></a>
</p>

## About Laravel

Laravel is a web application framework with expressive, elegant syntax. We believe development must be an enjoyable and creative experience to be truly fulfilling. Laravel takes the pain out of development by easing common tasks used in many web projects, such as:

- [Simple, fast routing engine](https://laravel.com/docs/routing).
- [Powerful dependency injection container](https://laravel.com/docs/container).
- Multiple back-ends for [session](https://laravel.com/docs/session) and [cache](https://laravel.com/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/docs/eloquent).
- Database agnostic [schema migrations](https://laravel.com/docs/migrations).
- [Robust background job processing](https://laravel.com/docs/queues).
- [Real-time event broadcasting](https://laravel.com/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel has the most extensive and thorough [documentation](https://laravel.com/docs) and video tutorial library of all modern web application frameworks, making it a breeze to get started with the framework. You can also check out [Laravel Learn](https://laravel.com/learn), where you will be guided through building a modern Laravel application.

If you don't feel like reading, [Laracasts](https://laracasts.com) can help. Laracasts contains thousands of video tutorials on a range of topics including Laravel, modern PHP, unit testing, and JavaScript. Boost your skills by digging into our comprehensive video library.

## Laravel Sponsors

We would like to extend our thanks to the following sponsors for funding Laravel development. If you are interested in becoming a sponsor, please visit the [Laravel Partners program](https://partners.laravel.com).

### Premium Partners

- **[Vehikl](https://vehikl.com)**
- **[Tighten Co.](https://tighten.co)**
- **[Kirschbaum Development Group](https://kirschbaumdevelopment.com)**
- **[64 Robots](https://64robots.com)**
- **[Curotec](https://www.curotec.com/services/technologies/laravel)**
- **[DevSquad](https://devsquad.com/hire-laravel-developers)**
- **[Redberry](https://redberry.international/laravel-development)**
- **[Active Logic](https://activelogic.com)**

## Contributing

Thank you for considering contributing to the Laravel framework! The contribution guide can be found in the [Laravel documentation](https://laravel.com/docs/contributions).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

If you discover a security vulnerability within Laravel, please send an e-mail to Taylor Otwell via [taylor@laravel.com](mailto:taylor@laravel.com). All security vulnerabilities will be promptly addressed.

## License

The Laravel framework is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
