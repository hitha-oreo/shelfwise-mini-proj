package com.shelfwise.repository;

import com.shelfwise.model.Loan;
import com.shelfwise.model.LoanStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface LoanRepository extends JpaRepository<Loan, Long> {

    List<Loan> findByStatusOrderByDueDateAsc(LoanStatus status);

    List<Loan> findAllByOrderByIdDesc();

    List<Loan> findByMemberIdOrderByIdDesc(Long memberId);

    long countByStatus(LoanStatus status);

    long countByMemberIdAndStatus(Long memberId, LoanStatus status);

    long countByBookIdAndStatus(Long bookId, LoanStatus status);

    long countByBookId(Long bookId);

    long countByMemberId(Long memberId);

    boolean existsByBookIdAndMemberIdAndStatus(Long bookId, Long memberId, LoanStatus status);

    List<Loan> findByStatusAndDueDateBeforeOrderByDueDateAsc(LoanStatus status, LocalDate date);

    List<Loan> findByIssueDateGreaterThanEqual(LocalDate date);

    List<Loan> findTop8ByOrderByIdDesc();

    @Query("select coalesce(sum(l.fine), 0) from Loan l where l.status = com.shelfwise.model.LoanStatus.RETURNED")
    long sumCollectedFines();

    interface TopBook {
        Long getBookId();
        String getTitle();
        String getAuthor();
        long getLoans();
    }

    @Query("""
            select l.book.id as bookId, l.book.title as title, l.book.author as author, count(l) as loans
            from Loan l
            group by l.book.id, l.book.title, l.book.author
            order by count(l) desc
            """)
    List<TopBook> findTopBooks(Pageable pageable);

    @Query("select l from Loan l where l.status = :status and l.member.id = :memberId order by l.dueDate asc")
    List<Loan> findActiveForMember(@Param("memberId") Long memberId, @Param("status") LoanStatus status);
}
