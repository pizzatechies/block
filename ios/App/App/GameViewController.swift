import Capacitor
import UIKit

/// Holds the game's page inside the safe area, with room for a banner strip under it.
/// The page gets shorter when the strip appears, so an ad never covers the game.
class GameViewController: UIViewController {
    private let page = PageViewController()
    private var pageBottom: NSLayoutConstraint!

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 0x8F / 255, green: 0x24 / 255, blue: 0x33 / 255, alpha: 1)
                : UIColor(red: 0xFF / 255, green: 0x6A / 255, blue: 0x55 / 255, alpha: 1)
        }

        addChild(page)
        let game: UIView = page.view
        game.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(game)
        let safe = view.safeAreaLayoutGuide
        pageBottom = safe.bottomAnchor.constraint(equalTo: game.bottomAnchor)
        NSLayoutConstraint.activate([
            game.topAnchor.constraint(equalTo: safe.topAnchor),
            game.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            game.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            pageBottom
        ])
        page.didMove(toParent: self)
    }

    func addBanner(_ banner: UIView, size: CGSize) {
        banner.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(banner)
        NSLayoutConstraint.activate([
            banner.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            banner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            banner.widthAnchor.constraint(equalToConstant: size.width),
            banner.heightAnchor.constraint(equalToConstant: size.height)
        ])
    }

    func makeRoom(forBannerHeight height: CGFloat) {
        pageBottom.constant = height
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }
    override var childForStatusBarStyle: UIViewController? { page }
    override var childForStatusBarHidden: UIViewController? { page }
}

class PageViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LevelPlayPlugin())
        bridge?.registerPluginInstance(ShellPlugin())
    }
}
