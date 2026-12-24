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

    func testAcaanStaysLockedWithoutRules() {
        launch()
        app.swipeUp()
        tap("tile-acaan")
        XCTAssertTrue(app.staticTexts["Needs rules"].firstMatch.waitForExistence(timeout: 5))
        shot("09-acaan-setup")
        tap("start")
        sleep(1)
        shot("10-acaan-question")
        tap("digit-6"); tap("digit-0"); tap("submit")
        XCTAssertFalse(app.buttons["continue"].waitForExistence(timeout: 1), "60 is not a position and must not be recorded")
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
        app.tabBars.buttons["Settings"].tap()
        sleep(1)
        shot("15-settings")
        app.swipeUp()
        tap("acaan-rules")
        sleep(1)
        shot("16-acaan-rules")
    }
}
