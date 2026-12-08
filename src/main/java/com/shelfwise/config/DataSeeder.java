package com.shelfwise.config;

import com.shelfwise.model.*;
import com.shelfwise.repository.BookRepository;
import com.shelfwise.repository.LoanRepository;
import com.shelfwise.repository.MemberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Fills an empty database with sample books, members and loans so the app
 * looks alive on first run. Does nothing if books already exist.
 * Turn off with library.seed-demo-data=false.
 */
@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final BookRepository books;
    private final MemberRepository members;
    private final LoanRepository loans;
    private final LibraryProperties props;
    private final Clock clock;

    public DataSeeder(BookRepository books, MemberRepository members, LoanRepository loans,
                      LibraryProperties props, Clock clock) {
        this.books = books;
        this.members = members;
        this.loans = loans;
        this.props = props;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!props.seedDemoData() || books.count() > 0) return;

        List<Book> b = books.saveAll(List.of(
                new Book("9780134685991", "Effective Java", "Joshua Bloch", "Programming", 2018, "P-01", 4,
                        "Best practices for the Java platform, covering generics, lambdas, streams and more."),
                new Book("9780132350884", "Clean Code", "Robert C. Martin", "Programming", 2008, "P-02", 3,
                        "A handbook of agile software craftsmanship."),
                new Book("9780262046305", "Introduction to Algorithms", "Cormen, Leiserson, Rivest, Stein", "Computer Science", 2022, "C-01", 5,
                        "The classic algorithms textbook, 4th edition."),
                new Book("9781449373320", "Designing Data-Intensive Applications", "Martin Kleppmann", "Computer Science", 2017, "C-02", 2,
                        "The big ideas behind reliable, scalable and maintainable systems."),
                new Book("9780073523323", "Database System Concepts", "Silberschatz, Korth, Sudarshan", "Databases", 2019, "D-01", 4,
                        "Core database theory: relational model, SQL, transactions, indexing."),
                new Book("9781492077992", "Learning SQL", "Alan Beaulieu", "Databases", 2020, "D-02", 2,
                        "Generate, manipulate and retrieve data with SQL."),
                new Book("9780143127550", "To Kill a Mockingbird", "Harper Lee", "Fiction", 1960, "F-01", 3,
                        "A story of justice and childhood in the American South."),
                new Book("9780451524935", "1984", "George Orwell", "Fiction", 1949, "F-02", 3,
                        "A dystopian novel about surveillance and truth."),
                new Book("9780143424109", "The God of Small Things", "Arundhati Roy", "Fiction", 1997, "F-03", 2,
                        "Booker Prize winning novel set in Kerala."),
                new Book("9780062316097", "Sapiens", "Yuval Noah Harari", "History", 2015, "H-01", 3,
                        "A brief history of humankind."),
                new Book("9780143031031", "India After Gandhi", "Ramachandra Guha", "History", 2007, "H-02", 2,
                        "The history of the world's largest democracy."),
                new Book("9780735211292", "Atomic Habits", "James Clear", "Self Help", 2018, "S-01", 4,
                        "Tiny changes, remarkable results."),
                new Book("9780553380163", "A Brief History of Time", "Stephen Hawking", "Science", 1998, "N-01", 2,
                        "From the Big Bang to black holes."),
                new Book("9780198788607", "The Selfish Gene", "Richard Dawkins", "Science", 2016, "N-02", 1,
                        "A gene-centred view of evolution."),
                new Book("9789386228055", "Wings of Fire", "A. P. J. Abdul Kalam", "Biography", 1999, "B-01", 3,
                        "An autobiography of the Missile Man of India.")
        ));

        List<Member> m = List.of(
                new Member("Aarav Sharma", "aarav.sharma@college.edu", "9876543210", MemberType.STUDENT, "Computer Science"),
                new Member("Diya Patel", "diya.patel@college.edu", "9812345678", MemberType.STUDENT, "Information Technology"),
                new Member("Rohan Iyer", "rohan.iyer@college.edu", "9898989898", MemberType.STUDENT, "Electronics"),
                new Member("Ananya Reddy", "ananya.reddy@college.edu", "9765432109", MemberType.STUDENT, "Mechanical"),
                new Member("Dr. Meera Nair", "meera.nair@college.edu", "9845012345", MemberType.FACULTY, "Computer Science"),
                new Member("Prof. Vikram Singh", "vikram.singh@college.edu", "9900112233", MemberType.FACULTY, "Mathematics"),
                new Member("Kabir Khan", "kabir.khan@college.edu", "9123456780", MemberType.STAFF, "Library")
        );
        for (Member member : m) {
            Member saved = members.save(member);
            saved.setMemberCode(String.format("SW-%04d", saved.getId()));
        }

        LocalDate today = LocalDate.now(clock);
        // book index, member index, days ago issued, returned days ago (-1 = still out)
        int[][] plan = {
                {0, 0, 150, 140}, {2, 1, 130, 118}, {7, 2, 120, 110}, {11, 3, 100, 95},
                {0, 4, 90, 70}, {4, 5, 75, 66}, {9, 0, 60, 41}, {2, 4, 55, 40},
                {11, 1, 45, 30}, {0, 2, 40, 35}, {3, 4, 35, 20},
                {6, 3, 30, 10},          // returned late -> fine
                {1, 0, 25, -1},          // overdue
                {12, 2, 20, -1},         // overdue
                {2, 1, 10, -1}, {5, 4, 8, -1}, {11, 5, 5, -1}, {14, 6, 3, -1}, {9, 3, 1, -1}
        };
        for (int[] p : plan) {
            Book book = b.get(p[0]);
            Member member = m.get(p[1]);
            LocalDate issued = today.minusDays(p[2]);
            Loan loan = new Loan(book, member, issued, issued.plusDays(props.loanDays()));
            if (p[3] >= 0) {
                LocalDate returned = today.minusDays(p[3]);
                long late = Math.max(0, ChronoUnit.DAYS.between(loan.getDueDate(), returned));
                loan.setReturnDate(returned);
                loan.setFine((int) (late * props.finePerDay()));
                loan.setStatus(LoanStatus.RETURNED);
            } else {
                book.setAvailableCopies(book.getAvailableCopies() - 1);
            }
            loans.save(loan);
        }
        log.info("Shelfwise: seeded {} books, {} members, {} loans", b.size(), m.size(), plan.length);
    }
}
