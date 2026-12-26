// TF-457: one secure connection from INSIDE the iPhone simulator (built and started by ios_wait_trust.sh).
// It takes the same road as the app: iOS's own web client, so iOS's certificate service (trustd) must answer.
// Any HTTP answer is good ("NET OK 200"); no answer or a broken handshake prints "NET FAIL <code>".
import Foundation

let address = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "https://app.mettleup.fit/robots.txt"
guard let url = URL(string: address) else {
    print("NET BADURL")
    exit(2)
}
let settings = URLSessionConfiguration.ephemeral
settings.timeoutIntervalForRequest = 12
settings.timeoutIntervalForResource = 12
let done = DispatchSemaphore(value: 0)
var line = "NET FAIL no-answer"
var code: Int32 = 1
URLSession(configuration: settings).dataTask(with: url) { _, response, error in
    if let http = response as? HTTPURLResponse {
        line = "NET OK \(http.statusCode)"
        code = 0
    } else if let error = error as NSError? {
        line = "NET FAIL \(error.code)"
    }
    done.signal()
}.resume()
_ = done.wait(timeout: .now() + 15)
print(line)
exit(code)
