cask "latata-hub" do
  version "1.7.0"
  sha256 "c2cd7b548a794cc4ee877cd6936a89854f09eccef2727af2a4c0e4e1413554d5"

  url "https://github.com/wojtaczu/Latata-Hub/releases/download/v#{version}/Latata.Hub-macos-arm64.zip"
  name "Latata.Hub"
  desc "Ultra-lightweight native macOS system & hardware monitor built with TinyJS"
  homepage "https://latacz.online/hub/"

  depends_on arch: :arm64
  depends_on macos: ">= :monterey"

  app "Latata.Hub.app"

  postflight do
    system_command "/usr/bin/xattr",
                   args: ["-cr", "#{appdir}/Latata.Hub.app"]
  end

  zap trash: [
    "~/Library/Application Support/Latata.Hub",
    "~/Library/Preferences/app.tinyjs.latata.hub.plist",
    "~/Library/Caches/app.tinyjs.latata.hub",
  ]
end
