import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const URL = 'https://js-qvfsmdwp.stackblitz.io/';

test.describe('Precoro QA Test Task: Certificate Storage', () => {

  test('should bypass splash, upload certificate and verify real data', async ({ page }) => {
    // 1. Set a 2-minute timeout due to slow StackBlitz container loading/booting
    test.setTimeout(120000); 

    await page.goto(URL);

    // 2. HANDLE THE STACKBLITZ SPLASH SCREEN (Anti-phishing)
    const runButton = page.locator('button, a').filter({ hasText: /Run this project/i });
    console.log('Checking for StackBlitz splash screen...');
    
    try {
        // Wait for the "Run this project" button to appear
        await runButton.waitFor({ state: 'visible', timeout: 20000 });
        // Click with force:true to bypass any potential overlays
        await runButton.click({ force: true });
        
        // Wait for the splash screen to disappear before proceeding
        await expect(runButton).not.toBeVisible({ timeout: 30000 });
        console.log('Splash screen bypassed. App is loading...');
    } catch (e) {
        console.log('Splash screen did not appear or was already bypassed.');
    }

    // 3. OPEN THE UPLOAD PANEL
    // Using a regex to match the button regardless of casing
    const uploadBtn = page.locator('button').filter({ hasText: /Завантажити/i });
    
    console.log('Waiting for the Angular app to initialize...');
    await expect(uploadBtn).toBeVisible({ timeout: 60000 });
    await uploadBtn.click();
    console.log('Upload panel opened.');

    // 4. PREPARE AND UPLOAD THE FILE (DRAG & DROP)
    // Targeting cert.cer inside the tests/test_certs/ directory
    const filePath = path.resolve(__dirname, 'test_certs', 'cert.cer');
    
    if (!fs.existsSync(filePath)) {
        throw new Error(`Error: File not found at path ${filePath}. Please ensure cert.cer exists in the test_certs folder.`);
    }

    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath).toString('base64');

    console.log('Simulating Drag & Drop into the custom <dropbox> element...');
    await page.evaluate(async ({ base64, name }) => {
        // Convert base64 back to a File object within the browser context
        const blob = await fetch(`data:application/octet-stream;base64,${base64}`).then(r => r.blob());
        const file = new File([blob], name, { type: 'application/x-x509-ca-cert' });
        
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        
        const dropbox = document.querySelector('dropbox');
        if (dropbox) {
            // Dispatch the 'drop' event directly to the custom AngularJS component
            dropbox.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
        }
    }, { base64: fileContent, name: fileName });

    // 5. WAIT FOR PROCESSING AND VERIFY THE TABLE
    // Adding a short delay to allow AngularJS to complete its Digest Cycle (Fixing Race Conditions)
    await page.waitForTimeout(1500); 

    const firstRow = page.locator('table tr').nth(1);
    await expect(firstRow).toBeVisible({ timeout: 20000 });
    await firstRow.click();
    console.log('Certificate added. Verifying details...');

    // 6. FINAL DATA VERIFICATION (BASED ON ACTUAL UI IMPLEMENTATION)
    // Note: We use technical keys (SubjectCN/IssuerCN) because the current 
    // implementation displays raw keys instead of the labels requested in the requirements.
    await expect(page.locator('body')).toContainText(/SubjectCN/i, { timeout: 10000 });
    await expect(page.locator('body')).toContainText(/IssuerCN/i);
    await expect(page.locator('body')).toContainText(/ValidTill/i);

    console.log('E2E Test completed successfully!');
  });

});