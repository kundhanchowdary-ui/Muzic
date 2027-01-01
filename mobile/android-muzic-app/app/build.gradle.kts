plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val ciVersionCode = providers.gradleProperty("verCode").map { it.toInt() }.getOrElse(1)
val ciVersionName = providers.gradleProperty("verName").getOrElse("1.0.0")

android {
    namespace = "com.muzic.player"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.muzic.player"
        minSdk = 26
        targetSdk = 35
        versionCode = ciVersionCode
        versionName = ciVersionName
    }

    val releaseKeystore = System.getenv("MUZIC_KEYSTORE")?.let(::file)?.takeIf { it.exists() }
    signingConfigs {
        if (releaseKeystore != null) {
            create("release") {
                storeFile = releaseKeystore
                storePassword = System.getenv("MUZIC_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("MUZIC_KEY_ALIAS")
                keyPassword = System.getenv("MUZIC_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}
