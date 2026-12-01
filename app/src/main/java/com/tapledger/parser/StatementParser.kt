package com.tapledger.parser

import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.util.DateTimeUtils
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeFormatterBuilder
import java.util.Locale
import java.util.regex.Pattern

data class ParsedStatementTransaction(
    val dateMillis: Long,
    val rawNarration: String,
    val cleanMerchant: String,
    val amountPaise: Long,
    val isDebit: Boolean,
    val referenceNumber: String? = null,
    val suggestedCategoryId: Long? = null,
    var isDuplicate: Boolean = false,
    var isSelected: Boolean = true
)

data class StatementParseResult(
    val transactions: List<ParsedStatementTransaction>,
    val totalRows: Int,
    val skippedRows: Int,
    val bankDetected: String? = null
)

object StatementParser {

    private val DATE_FORMATTERS = listOf(
        DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("dd-MM-yyyy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("dd/MM/yy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("dd-MM-yy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d/M/yy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d-M-yy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d/M/yyyy", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d-M-yyyy", Locale.ENGLISH),
        DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd-MMM-yyyy").toFormatter(Locale.ENGLISH),
        DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd MMM yyyy").toFormatter(Locale.ENGLISH),
        DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd-MMM-yy").toFormatter(Locale.ENGLISH),
        DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd MMM yy").toFormatter(Locale.ENGLISH),
        DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd/MMM/yyyy").toFormatter(Locale.ENGLISH),
        DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss", Locale.ENGLISH)
    )

    /**
     * Parses CSV or TSV content into a list of parsed financial transactions.
     * Guaranteed 100% offline with zero floating-point arithmetic.
     */
    fun parse(content: String): StatementParseResult {
        if (content.isBlank()) {
            return StatementParseResult(emptyList(), 0, 0, null)
        }

        val rawLines = content.lines().map { it.trim() }.filter { it.isNotEmpty() }
        if (rawLines.isEmpty()) {
            return StatementParseResult(emptyList(), 0, 0, null)
        }

        val delimiter = detectDelimiter(rawLines)
        val rows = rawLines.map { parseCsvLine(it, delimiter) }

        var headerIndex = -1
        var dateCol = -1
        var narrationCol = -1
        var debitCol = -1
        var creditCol = -1
        var amountCol = -1
        var typeCol = -1
        var refCol = -1
        var bankDetected: String? = null

        // Detect header row by scanning first 30 rows
        for (i in 0 until minOf(30, rows.size)) {
            val row = rows[i].map { it.trim().lowercase() }

            // Prioritize transaction date column over value date column
            var dIdx = row.indexOfFirst {
                it == "date" || it == "txn date" || it == "transaction date" || it == "tran date" || it == "trans date"
            }
            if (dIdx == -1) {
                dIdx = row.indexOfFirst { it == "value date" || it == "value dt" }
            }

            val nIdx = row.indexOfFirst {
                it.contains("narration") || it.contains("description") || it.contains("particulars") ||
                        it.contains("transaction details") || it.contains("remarks") || it == "details"
            }

            val debIdx = row.indexOfFirst {
                val clean = it.replace(".", "")
                clean == "withdrawal" || clean == "debit" || clean == "dr" ||
                        clean.contains("withdrawal amt") || clean.contains("debit amt") ||
                        clean.contains("withdrawal amount") || clean.contains("debit amount") ||
                        it.contains("withdrawal") || it.contains("debit")
            }

            val credIdx = row.indexOfFirst {
                val clean = it.replace(".", "")
                clean == "deposit" || clean == "credit" || clean == "cr" ||
                        clean.contains("deposit amt") || clean.contains("credit amt") ||
                        clean.contains("deposit amount") || clean.contains("credit amount") ||
                        it.contains("deposit") || it.contains("credit")
            }

            val amtIdx = row.indexOfFirst {
                it == "amount" || it == "txn amount" || it.contains("transaction amount") || it == "net amount"
            }
            val tIdx = row.indexOfFirst {
                it == "cr/dr" || it == "type" || it == "dr/cr" || it == "indicator"
            }
            val rIdx = row.indexOfFirst {
                it.contains("chq") || it.contains("cheque") || it.contains("ref") || it.contains("reference") || it.contains("utr")
            }

            if (dIdx != -1 && (nIdx != -1 || debIdx != -1 || credIdx != -1 || amtIdx != -1)) {
                headerIndex = i
                dateCol = dIdx
                narrationCol = if (nIdx != -1) nIdx else 1
                debitCol = debIdx
                creditCol = credIdx
                amountCol = amtIdx
                typeCol = tIdx
                refCol = rIdx

                // Infer bank name from header or prior rows
                val headerContext = rows.take(i + 1).flatten().joinToString(" ").lowercase()
                bankDetected = when {
                    headerContext.contains("hdfc") || (row.any { it.contains("value dt") } && row.any { it.contains("chq") }) -> "HDFC Bank"
                    headerContext.contains("sbi") || headerContext.contains("state bank") -> "State Bank of India"
                    headerContext.contains("icici") -> "ICICI Bank"
                    headerContext.contains("axis") -> "Axis Bank"
                    headerContext.contains("kotak") -> "Kotak Mahindra Bank"
                    headerContext.contains("indusind") -> "IndusInd Bank"
                    headerContext.contains("pnb") || headerContext.contains("punjab national") -> "PNB"
                    else -> "Standard CSV Statement"
                }
                break
            }
        }

        if (headerIndex == -1) {
            return StatementParseResult(emptyList(), rows.size, rows.size, null)
        }

        val parsedTransactions = mutableListOf<ParsedStatementTransaction>()
        var skippedCount = 0

        for (i in (headerIndex + 1) until rows.size) {
            val row = rows[i]
            if (row.size <= dateCol) {
                skippedCount++
                continue
            }

            val rawDate = row.getOrNull(dateCol)?.trim() ?: ""
            val dateMillis = parseDateToMillis(rawDate)
            if (dateMillis == null) {
                skippedCount++
                continue
            }

            val rawNarration = (if (narrationCol in row.indices) row[narrationCol] else "").trim()
            val rawRef = if (refCol in row.indices) {
                val r = row[refCol].trim()
                if (r.isBlank() || r.all { it == '0' } || r == "-" || r.equals("na", ignoreCase = true)) null else r
            } else null

            var amountPaise = 0L
            var isDebit = true
            var amountFound = false

            // Scenario 1: Separate Debit and Credit columns
            if (debitCol != -1 || creditCol != -1) {
                val debitStr = if (debitCol in row.indices) row[debitCol] else ""
                val creditStr = if (creditCol in row.indices) row[creditCol] else ""

                val parsedDebit = safeParsePaise(debitStr)
                val parsedCredit = safeParsePaise(creditStr)

                if (parsedDebit > 0L) {
                    amountPaise = parsedDebit
                    isDebit = true
                    amountFound = true
                } else if (parsedCredit > 0L) {
                    amountPaise = parsedCredit
                    isDebit = false
                    amountFound = true
                }
            }

            // Scenario 2: Single Amount column with optional Type column
            if (!amountFound && amountCol in row.indices) {
                val amtStr = row[amountCol]
                val parsedAmt = safeParsePaise(amtStr)
                if (parsedAmt > 0L) {
                    amountPaise = parsedAmt
                    val typeStr = (if (typeCol in row.indices) row[typeCol] else "").trim().uppercase()
                    isDebit = when {
                        typeStr.contains("CR") || typeStr.contains("CREDIT") -> false
                        typeStr.contains("DR") || typeStr.contains("DEBIT") -> true
                        amtStr.trim().startsWith("-") -> true
                        else -> true
                    }
                    amountFound = true
                }
            }

            if (!amountFound || amountPaise <= 0L) {
                skippedCount++
                continue
            }

            val cleanMerchant = extractCleanMerchant(rawNarration)

            parsedTransactions.add(
                ParsedStatementTransaction(
                    dateMillis = dateMillis,
                    rawNarration = rawNarration.ifBlank { cleanMerchant },
                    cleanMerchant = cleanMerchant,
                    amountPaise = amountPaise,
                    isDebit = isDebit,
                    referenceNumber = rawRef
                )
            )
        }

        return StatementParseResult(
            transactions = parsedTransactions,
            totalRows = rows.size - (headerIndex + 1),
            skippedRows = skippedCount,
            bankDetected = bankDetected
        )
    }

    private val LEADING_DATE_REGEX = Regex(
        "^((?:\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4})|(?:\\d{4}-\\d{2}-\\d{2})|(?:\\d{1,2}[\\s-][A-Za-z]{3}[\\s-]\\d{2,4}))(?:\\s+(.*))?$"
    )

    private val PDF_AMOUNT_REGEX = Regex(
        "(?:^|\\s)(?:Rs\\.?|INR|₹)?\\s*([0-9]{1,3}(?:,[0-9]{2,3})*\\.[0-9]{2}|[0-9]+\\.[0-9]{2})(?:\\s*(CR|DR))?(?=\\s|$)",
        RegexOption.IGNORE_CASE
    )

    private val PDF_REF_REGEX = Regex("\\b([0-9]{9,16})\\b")

    private val PDF_BOILERPLATE_REGEX = Regex(
        "^(?:page\\s+\\d+|statement\\s+of|hdfc\\s+bank|state\\s+bank|icici\\s+bank|axis\\s+bank|kotak|" +
                "date\\s+narration|txn\\s+date|transaction\\s+date|account\\s+(?:no|number|summary)|" +
                "opening\\s+balance|closing\\s+balance|total\\s+|generated\\s+on|\\*\\*\\*|end\\s+of\\s+statement).*$",
        RegexOption.IGNORE_CASE
    )

    /**
     * Parses text extracted from an offline bank statement PDF.
     * Supports single-line and multi-line narrations and uses exact Long paise balance deltas
     * to determine Debit vs Credit when PDF columns collapse.
     */
    fun parsePdfText(content: String): StatementParseResult {
        if (content.isBlank()) {
            return StatementParseResult(emptyList(), 0, 0, null)
        }

        val lowerAll = content.lowercase()
        val bankDetected = when {
            lowerAll.contains("hdfc") -> "HDFC Bank (PDF)"
            lowerAll.contains("state bank") || lowerAll.contains("sbi") -> "State Bank of India (PDF)"
            lowerAll.contains("icici") -> "ICICI Bank (PDF)"
            lowerAll.contains("axis") -> "Axis Bank (PDF)"
            lowerAll.contains("kotak") -> "Kotak Mahindra Bank (PDF)"
            lowerAll.contains("indusind") -> "IndusInd Bank (PDF)"
            lowerAll.contains("pnb") || lowerAll.contains("punjab national") -> "PNB (PDF)"
            else -> "PDF Bank Statement"
        }

        val rawLines = content.lines().map { it.trim() }.filter { it.isNotEmpty() }
        var previousBalancePaise: Long? = null

        // Look for an explicit Opening Balance / Brought Forward line to seed exact balance delta
        for (line in rawLines) {
            val lowerLine = line.lowercase()
            if (lowerLine.contains("opening balance") || lowerLine.contains("brought forward") || lowerLine.contains("b/f")) {
                val matches = PDF_AMOUNT_REGEX.findAll(line).toList()
                val lastMatch = matches.lastOrNull()
                if (lastMatch != null) {
                    val bal = safeParsePaise(lastMatch.groupValues[1])
                    if (bal > 0L) {
                        previousBalancePaise = bal
                        break
                    }
                }
            }
        }

        // Group lines into candidate transaction blocks starting with a date
        val blocks = mutableListOf<Pair<Long, StringBuilder>>()
        for (line in rawLines) {
            val dateMatch = LEADING_DATE_REGEX.matchEntire(line)
            if (dateMatch != null) {
                val dateToken = dateMatch.groupValues[1].trim()
                val restOfLine = dateMatch.groupValues[2].trim()
                val dateMillis = parseDateToMillis(dateToken)
                if (dateMillis != null) {
                    blocks.add(dateMillis to StringBuilder(restOfLine))
                    continue
                }
            }

            if (blocks.isNotEmpty() && !PDF_BOILERPLATE_REGEX.matches(line)) {
                val current = blocks.last().second
                if (current.isNotEmpty()) current.append(' ')
                current.append(line)
            }
        }

        val parsedTransactions = mutableListOf<ParsedStatementTransaction>()
        var skippedCount = 0

        for ((dateMillis, bodyBuilder) in blocks) {
            val body = bodyBuilder.toString().trim()
            if (body.isBlank()) {
                skippedCount++
                continue
            }

            val amountMatches = PDF_AMOUNT_REGEX.findAll(body).toList()
            if (amountMatches.isEmpty()) {
                skippedCount++
                continue
            }

            val amountPaise: Long
            val closingBalancePaise: Long?
            val explicitCrDr: String

            if (amountMatches.size >= 2) {
                val balMatch = amountMatches.last()
                val amtMatch = amountMatches[amountMatches.size - 2]
                amountPaise = safeParsePaise(amtMatch.groupValues[1])
                closingBalancePaise = safeParsePaise(balMatch.groupValues[1])
                explicitCrDr = amtMatch.groupValues[2].uppercase()
            } else {
                val amtMatch = amountMatches.first()
                amountPaise = safeParsePaise(amtMatch.groupValues[1])
                closingBalancePaise = null
                explicitCrDr = amtMatch.groupValues[2].uppercase()
            }

            if (amountPaise <= 0L) {
                if (closingBalancePaise != null && closingBalancePaise > 0L) {
                    previousBalancePaise = closingBalancePaise
                }
                skippedCount++
                continue
            }

            val upperBody = body.uppercase()
            val isDebit = when {
                previousBalancePaise != null && closingBalancePaise != null &&
                        closingBalancePaise == previousBalancePaise - amountPaise -> true
                previousBalancePaise != null && closingBalancePaise != null &&
                        closingBalancePaise == previousBalancePaise + amountPaise -> false
                explicitCrDr == "CR" -> false
                explicitCrDr == "DR" -> true
                upperBody.contains("NEFT CR") || upperBody.contains("IMPS CR") ||
                        upperBody.contains("SALARY") || upperBody.contains("INTEREST CREDITED") ||
                        upperBody.contains("BY TRANSFER") || upperBody.contains("REFUND") -> false
                else -> true
            }

            if (closingBalancePaise != null && closingBalancePaise > 0L) {
                previousBalancePaise = closingBalancePaise
            }

            // Extract reference number (ignoring all-zeros)
            val refCandidate = PDF_REF_REGEX.find(body)?.groupValues?.get(1)
            val referenceNumber = if (!refCandidate.isNullOrBlank() && !refCandidate.all { it == '0' }) {
                refCandidate
            } else null

            // Strip trailing monetary tokens, secondary value date, and ref number to isolate narration
            val firstAmtStart = if (amountMatches.size >= 2) {
                amountMatches[amountMatches.size - 2].range.first
            } else {
                amountMatches.first().range.first
            }
            var rawNarration = body.substring(0, firstAmtStart).trim()
            // Remove trailing value date (e.g. 15/10/24 or 15-10-2024) if present
            rawNarration = rawNarration.replace(
                Regex("(?:\\s+(?:\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}[\\s-][A-Za-z]{3}[\\s-]\\d{2,4}))$"),
                ""
            ).trim()
            if (referenceNumber != null) {
                rawNarration = rawNarration.replace(referenceNumber, "").replace(Regex("\\s+"), " ").trim()
            }
            // Remove all-zero placeholder ref if present
            rawNarration = rawNarration.replace(Regex("\\b0{6,}\\b"), "").replace(Regex("\\s+"), " ").trim()

            val cleanMerchant = extractCleanMerchant(rawNarration)

            parsedTransactions.add(
                ParsedStatementTransaction(
                    dateMillis = dateMillis,
                    rawNarration = rawNarration.ifBlank { cleanMerchant },
                    cleanMerchant = cleanMerchant,
                    amountPaise = amountPaise,
                    isDebit = isDebit,
                    referenceNumber = referenceNumber
                )
            )
        }

        return StatementParseResult(
            transactions = parsedTransactions,
            totalRows = blocks.size,
            skippedRows = skippedCount,
            bankDetected = bankDetected
        )
    }

    private fun detectDelimiter(lines: List<String>): Char {
        val sample = lines.take(5).joinToString("\n")
        val tabCount = sample.count { it == '\t' }
        val commaCount = sample.count { it == ',' }
        return if (tabCount > commaCount) '\t' else ','
    }

    /**
     * Splits CSV line supporting quotes and escaped quotes.
     */
    fun parseCsvLine(line: String, delimiter: Char = ','): List<String> {
        val tokens = mutableListOf<String>()
        val sb = StringBuilder()
        var inQuotes = false
        var i = 0

        while (i < line.length) {
            val c = line[i]
            when {
                c == '"' -> {
                    if (inQuotes && i + 1 < line.length && line[i + 1] == '"') {
                        sb.append('"')
                        i++ // Skip escaped quote
                    } else {
                        inQuotes = !inQuotes
                    }
                }
                c == delimiter && !inQuotes -> {
                    tokens.add(sb.toString().trim())
                    sb.clear()
                }
                else -> {
                    sb.append(c)
                }
            }
            i++
        }
        tokens.add(sb.toString().trim())
        return tokens
    }

    private fun safeParsePaise(raw: String?): Long {
        if (raw.isNullOrBlank()) return 0L
        val cleaned = raw.trim()
            .replace("₹", "")
            .replace("INR", "", ignoreCase = true)
            .replace("Rs.", "", ignoreCase = true)
            .replace("Rs", "", ignoreCase = true)
            .replace(",", "")
            .replace(" ", "")
            .removePrefix("-")
            .removePrefix("+")
            .removeSurrounding("(", ")")
            .trim()

        if (cleaned.isEmpty() || cleaned == "0" || cleaned == "0.0" || cleaned == "0.00") return 0L

        return try {
            MoneyFormatter.parseRupeesStringToPaise(cleaned, allowZero = true)
        } catch (e: Exception) {
            0L
        }
    }

    private fun parseDateToMillis(dateStr: String): Long? {
        if (dateStr.isBlank()) return null
        val clean = dateStr.trim().replace(Regex("\\s+"), " ")

        for (formatter in DATE_FORMATTERS) {
            try {
                // Try as LocalDate
                val localDate = LocalDate.parse(clean, formatter)
                return localDate.atStartOfDay(DateTimeUtils.IST_ZONE).toInstant().toEpochMilli()
            } catch (e: Exception) {
                // Try as LocalDateTime
                try {
                    val localDateTime = LocalDateTime.parse(clean, formatter)
                    return localDateTime.atZone(DateTimeUtils.IST_ZONE).toInstant().toEpochMilli()
                } catch (e2: Exception) {
                    // Continue to next format
                }
            }
        }
        return null
    }

    /**
     * Cleans common Indian banking narrations into a readable merchant name.
     */
    fun extractCleanMerchant(narration: String): String {
        if (narration.isBlank()) return "Unknown Transaction"
        val text = narration.trim()

        // 1. UPI Slash format
        if (text.startsWith("UPI", ignoreCase = true) && text.contains("/")) {
            val parts = text.split("/")
            for (p in parts) {
                val candidate = p.trim()
                if (candidate.isNotBlank() &&
                    !candidate.equals("UPI", ignoreCase = true) &&
                    !candidate.equals("DR", ignoreCase = true) &&
                    !candidate.equals("CR", ignoreCase = true) &&
                    !candidate.all { it.isDigit() } &&
                    !isBankCode(candidate)
                ) {
                    return sanitizeMerchantName(candidate)
                }
            }
        }

        // 2. UPI Hyphen format
        if (text.startsWith("UPI-", ignoreCase = true)) {
            val parts = text.split("-")
            for (p in parts) {
                val candidate = p.trim()
                if (candidate.isNotBlank() &&
                    !candidate.equals("UPI", ignoreCase = true) &&
                    !candidate.contains("@") &&
                    !candidate.all { it.isDigit() }
                ) {
                    return sanitizeMerchantName(candidate)
                }
            }
        }

        // 3. POS format: e.g. POS 40129381 STARBUCKS BANGALORE IN
        if (text.startsWith("POS", ignoreCase = true)) {
            var rest = text.removePrefix("POS").removePrefix("pos").trim()
            rest = rest.replace(Regex("^[0-9]+\\s+"), "")
            rest = rest.replace(Regex("(?i)\\s+(?:BANGALORE|BENGALURU|MUMBAI|DELHI|CHENNAI|HYDERABAD|PUNE|KOLKATA|IN|IND)$"), "")
            rest = rest.replace(Regex("(?i)\\s+(?:BANGALORE|BENGALURU|MUMBAI|DELHI|CHENNAI|HYDERABAD|PUNE|KOLKATA|IN|IND)$"), "")
            return sanitizeMerchantName(rest)
        }

        // 4. ACH / NEFT / IMPS / RTGS / BIL format
        val leadingPrefix = Regex("^(?:ACH|NEFT|IMPS|RTGS|BIL)[\\s\\-_/]+", RegexOption.IGNORE_CASE)
        if (leadingPrefix.containsMatchIn(text)) {
            var rest = text.replace(leadingPrefix, "").trim()
            rest = rest.replace(Regex("^(?:DR|CR|D|C)[\\s\\-_/]+", RegexOption.IGNORE_CASE), "").trim()
            rest = rest.replace(Regex("^[A-Z]{4}[0-9]+[0-9A-Z]*[\\s\\-_/]+", RegexOption.IGNORE_CASE), "").trim()
            return sanitizeMerchantName(rest)
        }

        // 5. Fallback: take leading words up to 3 words
        val words = text.split(Regex("[/\\-_\\s]+")).filter { it.isNotBlank() }
        val filtered = words.filter { w ->
            !w.all { it.isDigit() } &&
                    !w.equals("UPI", ignoreCase = true) &&
                    !w.equals("DR", ignoreCase = true) &&
                    !w.equals("CR", ignoreCase = true) &&
                    !w.equals("POS", ignoreCase = true) &&
                    !isBankCode(w)
        }

        val result = filtered.take(3).joinToString(" ")
        return sanitizeMerchantName(result.ifBlank { text.take(30) })
    }

    private fun isBankCode(code: String): Boolean {
        val upper = code.uppercase()
        return upper in setOf("HDFC", "ICICI", "SBI", "AXIS", "KOTAK", "YESB", "PNB", "CITI", "HSBC", "BOB", "PAYTM", "AIRP")
    }

    private fun sanitizeMerchantName(raw: String): String {
        return raw.trim()
            .replace(Regex("(?i)\\b(?:pvt|ltd|limited|private)\\b"), "")
            .replace(Regex("[^A-Za-z0-9\\s.&-]"), "")
            .replace(Regex("\\s+"), " ")
            .trim()
            .ifBlank { "Bank Transaction" }
    }
}
