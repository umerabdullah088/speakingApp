const fs=require('node:fs');
const path=require('node:path');
if(!process.env.SP_KEYSTORE_BASE64||!process.env.RUNNER_TEMP){
 console.error('Set ANDROID_KEYSTORE_BASE64 and ANDROID_KEYSTORE_PASSWORD in GitHub Actions secrets.');process.exit(1);
}
const key=Buffer.from(process.env.SP_KEYSTORE_BASE64,'base64');
if(key.length<100)throw Error('Invalid keystore');
fs.writeFileSync(path.join(process.env.RUNNER_TEMP,'speakpath-release.p12'),key,{mode:0o600});
fs.appendFileSync('android/app/build.gradle',`
if (!System.getenv("SP_KEYSTORE_PASSWORD") || !System.getenv("SP_KEYSTORE_PATH")) {
    throw new GradleException("Release signing environment is missing")
}
android {
    signingConfigs {
        release {
            storeFile file(System.getenv("SP_KEYSTORE_PATH"))
            storePassword System.getenv("SP_KEYSTORE_PASSWORD")
            keyAlias "speakpath"
            keyPassword System.getenv("SP_KEYSTORE_PASSWORD")
        }
    }
    buildTypes { release { signingConfig signingConfigs.release } }
}
`);
