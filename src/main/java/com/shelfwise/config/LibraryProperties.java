package com.shelfwise.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Library rules, read from application.properties (library.*). */
@ConfigurationProperties(prefix = "library")
public record LibraryProperties(int loanDays, int finePerDay, boolean seedDemoData) {
    public LibraryProperties {
        if (loanDays <= 0) loanDays = 14;
        if (finePerDay < 0) finePerDay = 5;
    }
}
