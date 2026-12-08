package com.shelfwise.repository;

import com.shelfwise.model.Member;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MemberRepository extends JpaRepository<Member, Long> {

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    long countByActiveTrue();

    @Query("""
            select m from Member m
            where :q = '' or lower(m.fullName) like lower(concat('%', :q, '%'))
                          or lower(m.email) like lower(concat('%', :q, '%'))
                          or lower(m.memberCode) like lower(concat('%', :q, '%'))
            order by m.fullName asc
            """)
    List<Member> search(@Param("q") String q);
}
