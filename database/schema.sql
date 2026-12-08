-- =========================================================
-- Shelfwise - Library Management System
-- MySQL 8 schema
--
-- You don't HAVE to run this: Spring Boot (Hibernate) creates
-- the same tables automatically on first start. It is here so
-- you can create the database by hand, show it in your report,
-- or inspect it in MySQL Workbench.
--
--   mysql -u root -p < database/schema.sql
-- =========================================================

CREATE DATABASE IF NOT EXISTS shelfwise
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE shelfwise;

CREATE TABLE IF NOT EXISTS books (
    id               BIGINT        NOT NULL AUTO_INCREMENT,
    isbn             VARCHAR(20)   NOT NULL,
    title            VARCHAR(200)  NOT NULL,
    author           VARCHAR(120)  NOT NULL,
    genre            VARCHAR(60)   NOT NULL,
    published_year   INT           NULL,
    shelf_code       VARCHAR(20)   NULL,
    total_copies     INT           NOT NULL DEFAULT 1,
    available_copies INT           NOT NULL DEFAULT 1,
    description      VARCHAR(1000) NULL,
    created_at       DATETIME(6)   NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_books_isbn (isbn),
    CONSTRAINT chk_copies CHECK (available_copies >= 0 AND available_copies <= total_copies)
);

CREATE TABLE IF NOT EXISTS members (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    member_code VARCHAR(20)  NULL,
    full_name   VARCHAR(120) NOT NULL,
    email       VARCHAR(120) NOT NULL,
    phone       VARCHAR(20)  NULL,
    type        VARCHAR(20)  NOT NULL,          -- STUDENT | FACULTY | STAFF
    department  VARCHAR(80)  NULL,
    joined_on   DATE         NOT NULL,
    active      BIT(1)       NOT NULL DEFAULT 1,
    PRIMARY KEY (id),
    UNIQUE KEY uk_members_email (email),
    UNIQUE KEY uk_members_code (member_code)
);

CREATE TABLE IF NOT EXISTS loans (
    id          BIGINT      NOT NULL AUTO_INCREMENT,
    book_id     BIGINT      NOT NULL,
    member_id   BIGINT      NOT NULL,
    issue_date  DATE        NOT NULL,
    due_date    DATE        NOT NULL,
    return_date DATE        NULL,
    fine        INT         NOT NULL DEFAULT 0,  -- rupees, charged on return
    renewals    INT         NOT NULL DEFAULT 0,
    status      VARCHAR(20) NOT NULL,            -- ISSUED | RETURNED
    PRIMARY KEY (id),
    KEY idx_loan_status (status),
    KEY idx_loan_due (due_date),
    CONSTRAINT fk_loans_book   FOREIGN KEY (book_id)   REFERENCES books (id),
    CONSTRAINT fk_loans_member FOREIGN KEY (member_id) REFERENCES members (id)
);

-- ---------------------------------------------------------
-- Handy queries for your viva / report
-- ---------------------------------------------------------

-- Books currently overdue, with the fine so far (Rs 5 per day)
-- SELECT b.title, m.full_name, l.due_date,
--        DATEDIFF(CURDATE(), l.due_date)     AS days_late,
--        DATEDIFF(CURDATE(), l.due_date) * 5 AS fine_so_far
-- FROM loans l
-- JOIN books b   ON b.id = l.book_id
-- JOIN members m ON m.id = l.member_id
-- WHERE l.status = 'ISSUED' AND l.due_date < CURDATE()
-- ORDER BY l.due_date;

-- Most borrowed books
-- SELECT b.title, COUNT(*) AS times_borrowed
-- FROM loans l JOIN books b ON b.id = l.book_id
-- GROUP BY b.id, b.title
-- ORDER BY times_borrowed DESC
-- LIMIT 5;
