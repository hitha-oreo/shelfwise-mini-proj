package com.shelfwise.exception;

/** Thrown when a library rule is broken (e.g. no copies left, loan limit reached). */
public class BusinessException extends RuntimeException {
    public BusinessException(String message) {
        super(message);
    }
}
