/** Prints a Staff Access Key in the format the sign-in form accepts. */
import { generateStaffKey } from '../../src/staff/crypto.ts';

console.log(generateStaffKey());
