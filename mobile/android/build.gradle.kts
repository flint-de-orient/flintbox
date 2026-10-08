allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

// Some plugins still pin an old compileSdk in their own build file
// (flutter_native_splash 2.4.4 pins 31), while the AndroidX libraries they
// depend on refuse to be consumed below 33/34 — which fails checkAarMetadata.
// Every Android subproject is pinned to the SDK and NDK the app uses, so the
// whole build compiles against one version.
//
// It has to run AFTER each subproject has read its own build file, otherwise
// that file overwrites this value. Projects already evaluated by the
// evaluationDependsOn(":app") block below are handled straight away, since
// Gradle refuses a late afterEvaluate.
subprojects {
    val pinSdk = {
        extensions.findByName("android")?.let { android ->
            val methods = android.javaClass.methods
            val byProperty = runCatching {
                methods.first { it.name == "setCompileSdk" && it.parameterCount == 1 }.invoke(android, 36)
            }
            if (byProperty.isFailure) {
                runCatching {
                    methods.first {
                        it.name == "compileSdkVersion" && it.parameterCount == 1 &&
                            it.parameterTypes[0] == Int::class.javaPrimitiveType
                    }.invoke(android, 36)
                }
            }
            runCatching {
                methods.first { it.name == "setNdkVersion" && it.parameterCount == 1 }
                    .invoke(android, "27.0.12077973")
            }
        }
        Unit
    }
    if (state.executed) pinSdk() else afterEvaluate { pinSdk() }
}

val newBuildDir: Directory = rootProject.layout.buildDirectory.dir("../../build").get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
