import SwiftUI
import Capacitor
import GameKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        TenfoldBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// Registers the app's own native plugins with the Capacitor bridge.
class TenfoldBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameCenterPlugin())
    }
}

// Apple Game Center: sign-in, score submission and Apple's own leaderboard screen.
// JS: Capacitor.registerPlugin('GameCenter').signIn() / .submitScore({ leaderboardIDs, score }) / .showLeaderboard({ leaderboardID })
//     / .reportAchievements({ achievements: [{ id, percent }] }) / .showAchievements()
@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLeaderboard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportAchievements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showAchievements", returnType: CAPPluginReturnPromise)
    ]
    private var pendingSignIn: [CAPPluginCall] = []
    private var handlerSet = false

    private func playerInfo() -> [String: Any] {
        let p = GKLocalPlayer.local
        return ["authenticated": p.isAuthenticated, "name": p.isAuthenticated ? p.displayName : ""]
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(playerInfo())
    }

    // Shows Apple's sign-in sheet the first time; afterwards signs in silently with a "Welcome back" banner.
    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if GKLocalPlayer.local.isAuthenticated { return call.resolve(self.playerInfo()) }
            self.pendingSignIn.append(call)
            if self.handlerSet { return }
            self.handlerSet = true
            GKLocalPlayer.local.authenticateHandler = { [weak self] vc, _ in
                guard let self = self else { return }
                if let vc = vc {
                    self.bridge?.viewController?.present(vc, animated: true)
                    return
                }
                let info = self.playerInfo()
                let calls = self.pendingSignIn
                self.pendingSignIn = []
                calls.forEach { $0.resolve(info) }
            }
        }
    }

    @objc func submitScore(_ call: CAPPluginCall) {
        let ids = call.getArray("leaderboardIDs", String.self) ?? []
        let score = call.getInt("score") ?? 0
        guard GKLocalPlayer.local.isAuthenticated else { return call.reject("not signed in to Game Center") }
        guard !ids.isEmpty else { return call.reject("no leaderboard ids") }
        GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local, leaderboardIDs: ids) { error in
            if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
        }
    }

    @objc func showLeaderboard(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let vc: GKGameCenterViewController
            if let id = call.getString("leaderboardID") {
                vc = GKGameCenterViewController(leaderboardID: id, playerScope: .global, timeScope: .allTime)
            } else {
                vc = GKGameCenterViewController(state: .leaderboards)
            }
            vc.gameCenterDelegate = self
            self.bridge?.viewController?.present(vc, animated: true)
            call.resolve()
        }
    }

    // achievements: [{ id, percent }] — Game Center keeps the highest percent reported and shows its own banner at 100.
    @objc func reportAchievements(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated else { return call.reject("not signed in to Game Center") }
        let list = call.getArray("achievements", JSObject.self) ?? []
        let items: [GKAchievement] = list.compactMap { o in
            guard let id = o["id"] as? String else { return nil }
            let a = GKAchievement(identifier: id)
            a.percentComplete = min(100, max(0, (o["percent"] as? NSNumber)?.doubleValue ?? 0))
            a.showsCompletionBanner = true
            return a
        }
        guard !items.isEmpty else { return call.resolve() }
        GKAchievement.report(items) { error in
            if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
        }
    }

    @objc func showAchievements(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let vc = GKGameCenterViewController(state: .achievements)
            vc.gameCenterDelegate = self
            self.bridge?.viewController?.present(vc, animated: true)
            call.resolve()
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
