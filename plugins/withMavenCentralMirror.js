const { withAppBuildGradle, withSettingsGradle } = require("expo/config-plugins");

const MIRROR = "https://maven-central.storage-download.googleapis.com/maven2/";
const MARKER = "MavenCentralGoogleMirror";

function withMavenCentralMirror(config) {
  config = withSettingsGradle(config, (mod) => {
    if (mod.modResults.contents.includes(MARKER)) return mod;
    const snippet = `maven { name = "${MARKER}"; url = uri("${MIRROR}") }\n        mavenCentral()`;
    mod.modResults.contents = mod.modResults.contents.replaceAll("mavenCentral()", snippet);
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes("bcprov-jdk15to18:1.81")) return mod;
    mod.modResults.contents =
      `configurations.all {
    resolutionStrategy {
        force "org.bouncycastle:bcprov-jdk15to18:1.81"
        force "org.bouncycastle:bcutil-jdk15to18:1.81"
    }
}

` + mod.modResults.contents;
    return mod;
  });

  return config;
}

module.exports = withMavenCentralMirror;
