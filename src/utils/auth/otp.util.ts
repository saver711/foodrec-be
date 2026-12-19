import { randomInt } from "node:crypto"

export const generateOtp = () => randomInt(100000, 1000000).toString()

// No SMS provider is wired up yet, so the code is only logged.
export const sendOtp = async (phone: string, otp: string) => {
  console.log(`Sending OTP ${otp} to phone ${phone}`)
}
