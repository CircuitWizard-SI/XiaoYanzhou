plugins {
    id("com.android.application")
}

val studyAssets = layout.buildDirectory.dir("generated/study-assets")
val syncStudyAssets by tasks.registering(Sync::class) {
    from(rootProject.file("web")) {
        into("www")
        exclude("pages/**", "materials/**", "sw.js", "offline-assets.js")
    }
    into(studyAssets)
}
tasks.named("preBuild").configure { dependsOn(syncStudyAssets) }

val releaseStore = providers.environmentVariable("SPRINT_KEYSTORE_PATH")
val requestedRelease = gradle.startParameter.taskNames.any {
    it.contains("release", ignoreCase = true) || it.substringAfterLast(':') in listOf("assemble", "build", "bundle")
}
if (requestedRelease && !releaseStore.isPresent) {
    throw GradleException("Set SPRINT_KEYSTORE_PATH, SPRINT_KEYSTORE_PASS, SPRINT_KEY_ALIAS and SPRINT_KEY_PASS before building a release.")
}

android {
    namespace = "com.circuitwizard.xiaoyanzhou"
    compileSdk = 35
    buildToolsVersion = "35.0.0"
    sourceSets.getByName("main").assets.srcDir(studyAssets)
    defaultConfig {
        applicationId = "com.circuitwizard.xiaoyanzhou.sprint"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }
    signingConfigs {
        if (releaseStore.isPresent) {
            create("release") {
                storeFile = file(releaseStore.get())
                storeType = "PKCS12"
                storePassword = providers.environmentVariable("SPRINT_KEYSTORE_PASS").get()
                keyAlias = providers.environmentVariable("SPRINT_KEY_ALIAS").get()
                keyPassword = providers.environmentVariable("SPRINT_KEY_PASS").get()
            }
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".preview"
            versionNameSuffix = "-preview"
        }
        release {
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
