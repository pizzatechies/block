import Capacitor
import UIKit

/// Hands over from the launch screen, and colours the strips around the page (behind the clock and the home bar)
/// to match the game's theme.
@objc(ShellPlugin)
public class ShellPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShellPlugin"
    public let jsName = "Shell"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ready", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "paint", returnType: CAPPluginReturnPromise)
    ]

    /// The page has drawn its first picture.
    @objc func ready(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            (self.bridge?.viewController?.parent as? GameViewController)?.uncover()
            call.resolve()
        }
    }

    @objc func paint(_ call: CAPPluginCall) {
        let text = call.getString("color") ?? ""
        guard text.count == 7, text.hasPrefix("#"), let rgb = Int(text.dropFirst(), radix: 16) else {
            return call.reject("Not a colour")
        }
        let color = UIColor(red: CGFloat(rgb >> 16 & 255) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
                            blue: CGFloat(rgb & 255) / 255, alpha: 1)
        DispatchQueue.main.async {
            let page = self.bridge?.viewController
            page?.parent?.view.backgroundColor = color
            page?.view.backgroundColor = color
            self.bridge?.webView?.backgroundColor = color
            self.bridge?.webView?.scrollView.backgroundColor = color
            call.resolve()
        }
    }
}
