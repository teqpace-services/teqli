// The engine is prebuilt: scripts/build-android.sh puts it in src/main/jniLibs.
plugins {
    id("com.android.library") version "8.13.0"
    id("org.jetbrains.kotlin.android") version "2.2.10"
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.10"
    `maven-publish`
}

group = "com.teqpace"
version = "0.0.1"

android {
    namespace = "com.teqpace.teqli"
    compileSdk = 36
    // Or the phone covers the tests with a warning that they were made for old phones.
    testOptions { targetSdk = 36 }
    defaultConfig {
        minSdk = 24
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        consumerProguardFiles("consumer-rules.pro")
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures { compose = true }
    sourceSets["androidTest"].assets.srcDirs("../../examples", "../../demos/web", "../../spec/samples")
    publishing { singleVariant("release") { withSourcesJar() } }
}
kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_11 } }

dependencies {
    api(platform("androidx.compose:compose-bom:2025.06.00"))
    api("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}

publishing {
    publications {
        register<MavenPublication>("release") {
            artifactId = "teqli"
            afterEvaluate { from(components["release"]) }
            pom {
                name = "Teqli"
                description = "Plays Teqli designs in Jetpack Compose"
                url = "https://teqli.teqpace.com"
                licenses {
                    license { name = "MIT" }
                    license { name = "Apache-2.0" }
                }
            }
        }
    }
}
