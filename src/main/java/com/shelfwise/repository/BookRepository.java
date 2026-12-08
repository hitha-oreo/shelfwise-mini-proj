package com.shelfwise.repository;

import com.shelfwise.model.Book;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface BookRepository extends JpaRepository<Book, Long> {

    boolean existsByIsbn(String isbn);

    boolean existsByIsbnAndIdNot(String isbn, Long id);

    /** Search by title / author / ISBN, optionally filtered by genre. Empty values mean "any". */
    @Query("""
            select b from Book b
            where (:q = '' or lower(b.title) like lower(concat('%', :q, '%'))
                           or lower(b.author) like lower(concat('%', :q, '%'))
                           or lower(b.isbn) like lower(concat('%', :q, '%')))
              and (:genre = '' or b.genre = :genre)
            order by b.title asc
            """)
    List<Book> search(@Param("q") String q, @Param("genre") String genre);

    @Query("select distinct b.genre from Book b order by b.genre")
    List<String> findAllGenres();

    @Query("select coalesce(sum(b.totalCopies), 0) from Book b")
    long sumTotalCopies();

    @Query("select coalesce(sum(b.availableCopies), 0) from Book b")
    long sumAvailableCopies();

    interface GenreCount {
        String getGenre();
        long getTitles();
    }

    @Query("select b.genre as genre, count(b) as titles from Book b group by b.genre order by count(b) desc")
    List<GenreCount> countByGenre();
}
