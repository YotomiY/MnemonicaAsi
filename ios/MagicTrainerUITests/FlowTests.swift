import XCTest

/// Plays through the app in the simulator and keeps a picture of each screen.
@MainActor
final class FlowTests: XCTestCase {
    private var app: XCUIApplication!
    // Written out again here on purpose: the test must not trust the app's own copy.
    private let stack = "4C 2H 7D 3C 4H 6D AS 5H 9S 2S QH 3D QC 8H 6S 5S 9H KC 2D JH 3S 8S 6H 10C 5D KD 2C 3H 8D 5C KS JD 8C 10S KH JC 7S 10H AD 4S 7H 4D AC 9C JS QD 7C QS 10D 6C AH 9D".split(separator: " ").map(String.init)

    private func launch(_ extra: String...) {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-uitest"] + extra
        app.launch()
    }
    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name; a.lifetime = .keepAlways
        add(a)
    }
    private func tap(_ id: String) {
        let b = app.descendants(matching: .any)[id].firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 8), "\(id) not found")
        b.tap()
    }
    private func pick(_ code: String) {
        tap("value-\(code.dropLast())"); tap("suit-\(code.last!)"); tap("submit")
    }

    func testButterfly() {
        launch()
        shot("01-home-new")
        tap("tile-butterfly")
        XCTAssertTrue(app.buttons["start"].waitForExistence(timeout: 5))
        shot("02-butterfly-setup")
        tap("start")
        XCTAssertTrue(app.descendants(matching: .any)["back"].firstMatch.waitForExistence(timeout: 5))
        sleep(1)
        shot("03-butterfly-question")
        pick("AS")
        XCTAssertTrue(app.buttons["continue"].waitForExistence(timeout: 5))
        sleep(1)
        shot("04-butterfly-feedback")
        tap("continue")
        pick("KD")
        tap("continue")
        tap("end")
        XCTAssertTrue(app.buttons["done"].waitForExistence(timeout: 5))
        sleep(2)
        shot("05-report")
        tap("done")
    }

    /// Answers from the published stack order; every answer must be marked correct.
    func testMnemonicaIsMarkedCorrectly() {
        launch()
        tap("tile-mnemonica")
        tap("start")
        for i in 0..<6 {
            let position = app.staticTexts["position"].firstMatch
            if position.waitForExistence(timeout: 1.5) {
                if i < 2 { shot("06-number-to-card") }
                pick(stack[Int(position.label)! - 1])
            } else {
                let spoken = app.descendants(matching: .any).matching(NSPredicate(format: "label MATCHES %@", "(A|[2-9]|10|J|Q|K) of (Spades|Hearts|Diamonds|Clubs)")).firstMatch.label
                let words = spoken.components(separatedBy: " of ")
                let n = stack.firstIndex(of: words[0] + String(words[1].first!))! + 1
                if i < 3 { shot("07-card-to-number") }
                for d in String(n) { tap("digit-\(d)") }
                tap("submit")
            }
            XCTAssertTrue(app.descendants(matching: .any)["correct"].firstMatch.waitForExistence(timeout: 5), "marked wrong")
            tap("continue")
        }
        tap("end")
        XCTAssertTrue(app.buttons["done"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["6 / 6"].exists)
        usleep(900_000)
        shot("08-perfect-report")
    }

    private func type(_ n: Int) { for d in String(n) { tap("digit-\(d)") }; tap("submit") }
    private func expectCorrect() {
        XCTAssertTrue(app.descendants(matching: .any)["correct"].firstMatch.waitForExistence(timeout: 5), "marked wrong")
    }
    /// The card on screen as a position in the stack.
    private func cardOnScreen() -> Int {
        let card = app.descendants(matching: .any).matching(NSPredicate(format: "label MATCHES %@", "(A|[2-9]|10|J|Q|K) of (Spades|Hearts|Diamonds|Clubs)")).firstMatch
        XCTAssertTrue(card.waitForExistence(timeout: 5))
        let words = card.label.components(separatedBy: " of ")
        return stack.firstIndex(of: words[0] + String(words[1].first!))! + 1
    }

    /// All three stages, worked out here with the book's plain arithmetic.
    func testAcaan() {
        launch()
        app.swipeUp()
        tap("tile-acaan")
        XCTAssertTrue(app.buttons["start"].waitForExistence(timeout: 5))
        shot("09-acaan-setup")
        tap("start")
        for i in 0..<2 {
            let pos = cardOnScreen(), num = Int(app.staticTexts["number"].firstMatch.label)!
            if i == 0 {
                shot("10-acaan-position")
                type(60)
                XCTAssertFalse(app.buttons["continue"].waitForExistence(timeout: 1), "60 is not a position and must not be recorded")
            }
            type(pos)
            expectCorrect(); tap("continue")
            let cut = num == pos ? 0 : num < pos ? pos - num : 52 - (num - pos)
            type(cut)
            expectCorrect()
            if i == 0 { usleep(700_000); shot("10b-acaan-break") }
            tap("continue")
            if i == 0 { usleep(700_000); shot("10c-acaan-handling") }
            app.buttons[cut == 0 ? "option-none" : cut <= 26 ? "option-right" : "option-left"].firstMatch.tap()
            expectCorrect(); tap("continue")
            if i == 0 { usleep(700_000); shot("10d-acaan-result") }
            tap("continue")
        }
    }

    private func waitFor(_ text: String) {
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch.waitForExistence(timeout: 8), "\(text) not found")
    }

    /// Two PDFs whose page 1 is on sheet 5: one belongs to a known book, one is new.
    func testImportAndReadBooks() {
        launch("-sample", "-import")
        app.tabBars.buttons["Library"].tap()
        let save = app.buttons["import-save"]
        XCTAssertTrue(save.waitForExistence(timeout: 8))
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: save)
        waitForExpectations(timeout: 20)
        waitFor("Page numbers recognised")
        shot("17-import")
        save.tap()
        waitFor("Another Book")
        sleep(1)
        shot("18-books")
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Sample Book of Cards")).firstMatch.tap()
        waitFor("Referenced in")
        shot("19-book")
        // From a reference straight to the printed page.
        app.buttons["page 12"].firstMatch.tap()
        let page = app.buttons["page-button"]
        XCTAssertTrue(page.waitForExistence(timeout: 8))
        XCTAssertEqual(page.label, "Page 12")
        sleep(2)
        shot("20-page-12")
        XCTAssertEqual(page.label, "Page 12")
        app.buttons["Next page"].tap()
        sleep(1)
        XCTAssertEqual(page.label, "Page 13")
        page.tap()
        app.alerts.textFields.firstMatch.typeText("30")
        app.alerts.buttons["Go"].tap()
        sleep(2)
        XCTAssertEqual(page.label, "Page 30")
        shot("21-page-30")
        tap("page-panel")
        tap("new-note")
        app.typeText("Compare with SB 12")
        tap("add-note")
        waitFor("Compare with")
        sleep(1)
        shot("22-page-notes")
        app.buttons["Done"].tap()
        app.navigationBars.buttons.firstMatch.tap()
        waitFor("Page 30")
    }

    func testSyncSignIn() {
        launch("-sample")
        app.tabBars.buttons["Settings"].tap()
        tap("sync")
        let site = app.textFields["sync-site"]
        XCTAssertTrue(site.waitForExistence(timeout: 8))
        shot("30-sync")
        XCTAssertFalse(app.buttons["sync-sign-in"].isEnabled)
        site.tap(); site.typeText("http://not-secure.example")
        let email = app.textFields["sync-email"]
        email.tap(); email.typeText("me@example.com")
        let password = app.secureTextFields["sync-password"]
        password.tap(); password.typeText("a-password\n")
        waitFor("Card Magic was not found")
        shot("31-sync-error")
    }

    func testLibraryEntries() {
        launch("-sample")
        app.tabBars.buttons["Library"].tap()
        tap("kind-routine")
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Sample Evening")).firstMatch.tap()
        XCTAssertTrue(app.buttons["play"].waitForExistence(timeout: 5))
        shot("23-routine")
        tap("play")
        tap("next-step")
        sleep(1)
        shot("24-rehearsal")
        tap("close-player")
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Sample Opener")).firstMatch.tap()
        waitFor("Hold a")
        sleep(1)
        shot("25-trick")
        let link = app.links.matching(NSPredicate(format: "label CONTAINS %@", "page 7")).firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: 5), "references in texts are links")
        link.tap()
        waitFor("Choose the PDF")
        shot("26-no-pdf")
        app.navigationBars.buttons.firstMatch.tap()
        app.buttons["Edit"].tap()
        XCTAssertTrue(app.textFields["item-name"].firstMatch.waitForExistence(timeout: 5))
        sleep(1)
        shot("27-editor")
        app.buttons["Cancel"].tap()
        // A new trick, with a reference written by the button.
        app.navigationBars.buttons.firstMatch.tap()
        sleep(1)
        app.navigationBars.buttons.firstMatch.tap()
        tap("library-add")
        app.buttons["New trick"].tap()
        tap("item-name")
        app.typeText("Written by the test")
        app.swipeUp()
        tap("ref-effect")
        tap("ref-page")
        app.typeText("20")
        tap("ref-insert")
        sleep(1)
        shot("28-reference")
        tap("save-item")
        waitFor("Sample Book of Cards, page 20")
        shot("29-new-trick")
    }

    func testBrowsing() {
        launch("-sample")
        sleep(1)
        shot("11-home")
        app.tabBars.buttons["Stack"].tap()
        XCTAssertTrue(app.buttons["7, A of Spades"].waitForExistence(timeout: 5))
        app.buttons["7, A of Spades"].tap()
        app.buttons["2, 2 of Hearts"].tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Forward 47")).firstMatch.waitForExistence(timeout: 5))
        shot("12-stack")
        app.tabBars.buttons["Progress"].tap()
        sleep(1)
        shot("13-progress")
        app.swipeUp()
        shot("14-progress-more")
        // The tab bar shrinks while scrolling down and comes back on the way up.
        app.swipeDown(); app.swipeDown()
        XCTAssertTrue(app.tabBars.buttons["Settings"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Settings"].tap()
        sleep(1)
        shot("15-settings")
        app.swipeUp()
        tap("acaan-rules")
        sleep(1)
        shot("16-acaan-rules")
    }
}
