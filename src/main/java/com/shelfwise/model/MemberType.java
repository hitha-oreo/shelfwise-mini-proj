package com.shelfwise.model;

/** Type of member decides how many books they can borrow at once. */
public enum MemberType {
    STUDENT(3),
    FACULTY(6),
    STAFF(4);

    private final int maxLoans;

    MemberType(int maxLoans) { this.maxLoans = maxLoans; }

    public int getMaxLoans() { return maxLoans; }
}
