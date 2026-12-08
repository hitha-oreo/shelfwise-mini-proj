# Shelfwise: Library Management System

A full-stack library management system built with **Java 21, Spring Boot 4, Spring Data JPA and MySQL**, with a custom single-page frontend written in plain HTML, CSS and JavaScript. It needs no Node or build step.

![stack](https://img.shields.io/badge/Java-21-orange) ![stack](https://img.shields.io/badge/Spring%20Boot-4.0-green) ![stack](https://img.shields.io/badge/MySQL-8-blue)

## Features

| Module | What it does |
|---|---|
| **Overview** | Live stats (titles, copies on shelf, members, overdue loans, fines), loans-per-month chart, genre breakdown, most borrowed books, overdue list with one-click return, recent activity |
| **Catalogue** | Books shown as **spines on a bookshelf**, grouped by genre (or a classic table view). Search by title, author or ISBN, filter by genre, add, edit and delete books, see copies in and out |
| **Members** | Library cards with auto-generated card numbers (`SW-0001`), member types with different borrowing limits, borrowing history, activate and deactivate |
| **Circulation** | Issue books with a live due-date preview, return, renew (once), automatic fines for late returns |
| **Extras** | `Ctrl + K` command palette to jump to any book or member, dark mode, responsive layout, toast notifications, validation errors shown next to form fields |

### Business rules (in `LoanService`)
- Loan period: **14 days** (configurable), renewable **once**, and not after the due date
- Fine: **₹5 per day** late (configurable), charged on return
- Borrowing limits: Student **3**, Staff **4**, Faculty **6**
- A member with an overdue book can't borrow more books
- Inactive members can't borrow, and a member can't hold two copies of the same book
- Books or members with loan history can't be deleted (members can be deactivated instead)

## Tech stack & architecture

```
Browser (index.html + app.js)
        │  fetch() JSON
        ▼
Controller layer   →  REST endpoints under /api
Service layer      →  business rules, @Transactional
Repository layer   →  Spring Data JPA (JPQL queries)
        ▼
MySQL 8  (tables: books, members, loans)
```

```
src/main/java/com/shelfwise
├── ShelfwiseApplication.java
├── config/       LibraryProperties, ClockConfig, DataSeeder (sample data)
├── model/        Book, Member, Loan, MemberType, LoanStatus   (JPA entities)
├── repository/   BookRepository, MemberRepository, LoanRepository
├── service/      BookService, MemberService, LoanService, DashboardService
├── controller/   BookController, MemberController, LoanController, DashboardController
├── dto/          IssueRequest, LoanView, DashboardStats, ApiError
└── exception/    NotFoundException, BusinessException, GlobalExceptionHandler
src/main/resources
├── application.properties        MySQL settings + library rules
├── application-demo.properties   in-memory H2 (runs without MySQL)
└── static/                       frontend: index.html, css/styles.css, js/app.js
database/schema.sql               MySQL DDL + example report queries
```

### ER diagram

```
members 1 ──── * loans * ──── 1 books
  id, member_code, full_name,     id, book_id, member_id,        id, isbn, title, author,
  email, phone, type,             issue_date, due_date,          genre, published_year,
  department, joined_on, active   return_date, fine, renewals,   shelf_code, total_copies,
                                  status                         available_copies, description
```

## Getting started

### Prerequisites
- **JDK 21** or newer
- **Maven 3.9+** (or use the one built into IntelliJ IDEA or Eclipse)
- **MySQL 8** (optional, see the demo mode below)

### Option A: run with MySQL
1. Start MySQL and make sure you know your root password.
2. Optional: create the schema by hand with `mysql -u root -p < database/schema.sql`. If you skip this, the app creates the database and tables on first start.
3. Set your MySQL credentials. Either edit `src/main/resources/application.properties` or use environment variables:
   ```bash
   # Windows (PowerShell)
   $env:DB_USER="root"; $env:DB_PASSWORD="yourpassword"
   # macOS / Linux
   export DB_USER=root DB_PASSWORD=yourpassword
   ```
4. Run:
   ```bash
   mvn spring-boot:run
   ```
5. Open **http://localhost:8080**

On the first run the app adds 15 books, 7 members and some loan history, including overdue loans, so the dashboard has data to show. Turn this off with `library.seed-demo-data=false`.

### Option B: quick demo without MySQL
```bash
mvn spring-boot:run -Dspring-boot.run.profiles=demo
```
This uses an in-memory H2 database, so the data resets every time the app restarts.

### Run the tests
```bash
mvn test
```

### Build a runnable jar
```bash
mvn clean package
java -jar target/shelfwise-1.0.0.jar
```

## REST API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/dashboard` | All dashboard statistics |
| GET | `/api/rules` | Loan period, fine per day, borrowing limits |
| GET | `/api/books?q=&genre=` | Search books |
| GET | `/api/books/genres` | Distinct genres |
| GET / POST | `/api/books`, `/api/books/{id}` | Get or create a book |
| PUT / DELETE | `/api/books/{id}` | Update or delete a book |
| GET | `/api/members?q=` | Search members |
| POST / PUT / DELETE | `/api/members`, `/api/members/{id}` | Create, update or delete a member |
| PATCH | `/api/members/{id}/active?value=false` | Deactivate or reactivate |
| GET | `/api/members/{id}/loans` | A member's borrowing history |
| GET | `/api/loans?filter=all\|active\|overdue\|returned` | List loans |
| POST | `/api/loans` | Issue: `{ "bookId": 1, "memberId": 2, "days": 14 }` |
| POST | `/api/loans/{id}/return` | Return a book (fine is calculated) |
| POST | `/api/loans/{id}/renew` | Extend the due date once |

Errors come back as JSON, for example `{ "status": 409, "message": "No copies of \"1984\" are available right now" }`.

## Ideas to extend it
- Librarian login with Spring Security
- Reservation queue for books with no copies left
- Email reminders for due dates using `@Scheduled` and Spring Mail
- Book cover images from the Open Library API
- Export reports as CSV or PDF
