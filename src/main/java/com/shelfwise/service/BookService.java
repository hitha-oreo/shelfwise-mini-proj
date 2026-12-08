package com.shelfwise.service;

import com.shelfwise.exception.BusinessException;
import com.shelfwise.exception.NotFoundException;
import com.shelfwise.model.Book;
import com.shelfwise.model.LoanStatus;
import com.shelfwise.repository.BookRepository;
import com.shelfwise.repository.LoanRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class BookService {

    private final BookRepository books;
    private final LoanRepository loans;

    public BookService(BookRepository books, LoanRepository loans) {
        this.books = books;
        this.loans = loans;
    }

    @Transactional(readOnly = true)
    public List<Book> search(String q, String genre) {
        return books.search(clean(q), clean(genre));
    }

    @Transactional(readOnly = true)
    public List<String> genres() {
        return books.findAllGenres();
    }

    @Transactional(readOnly = true)
    public Book get(Long id) {
        return books.findById(id).orElseThrow(() -> new NotFoundException("Book #" + id + " not found"));
    }

    @Transactional
    public Book create(Book input) {
        String isbn = normalizeIsbn(input.getIsbn());
        if (books.existsByIsbn(isbn)) {
            throw new BusinessException("A book with ISBN " + isbn + " already exists");
        }
        input.setId(null);
        input.setIsbn(isbn);
        input.setAvailableCopies(input.getTotalCopies());
        return books.save(input);
    }

    @Transactional
    public Book update(Long id, Book input) {
        Book book = get(id);
        String isbn = normalizeIsbn(input.getIsbn());
        if (books.existsByIsbnAndIdNot(isbn, id)) {
            throw new BusinessException("Another book already uses ISBN " + isbn);
        }
        long onLoan = loans.countByBookIdAndStatus(id, LoanStatus.ISSUED);
        if (input.getTotalCopies() < onLoan) {
            throw new BusinessException(onLoan + " copies are currently on loan, total copies can't be lower than that");
        }
        book.setIsbn(isbn);
        book.setTitle(input.getTitle().trim());
        book.setAuthor(input.getAuthor().trim());
        book.setGenre(input.getGenre().trim());
        book.setPublishedYear(input.getPublishedYear());
        book.setShelfCode(input.getShelfCode());
        book.setDescription(input.getDescription());
        book.setTotalCopies(input.getTotalCopies());
        book.setAvailableCopies((int) (input.getTotalCopies() - onLoan));
        return book;
    }

    @Transactional
    public void delete(Long id) {
        Book book = get(id);
        if (loans.countByBookId(id) > 0) {
            throw new BusinessException("\"" + book.getTitle() + "\" has loan history and can't be deleted");
        }
        books.delete(book);
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim();
    }

    private static String normalizeIsbn(String isbn) {
        return isbn == null ? null : isbn.replaceAll("[\\s-]", "").toUpperCase();
    }
}
