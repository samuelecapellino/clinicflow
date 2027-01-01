<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Create a user for authentication tests.
     */
    private function createTestUser(): User
    {
        return User::create([
            'name' => 'ClinicFlow Test User',
            'email' => 'auth.test@example.com',
            'password' => 'ClinicFlow-Test-2026!',
        ]);
    }

    public function test_user_can_login_with_valid_credentials(): void
    {
        $user = $this->createTestUser();

        $response = $this->postJson('/login', [
            'email' => 'auth.test@example.com',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $response->assertOk();

        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_login_rejects_invalid_credentials(): void
    {
        $this->createTestUser();

        $response = $this->postJson('/login', [
            'email' => 'auth.test@example.com',
            'password' => 'Wrong-Password-2026!',
        ]);

        $response->assertUnprocessable();

        $response->assertJsonValidationErrors([
            'email',
        ]);

        $this->assertGuest('web');
    }

    public function test_authenticated_user_can_logout(): void
    {
        $user = $this->createTestUser();

        $this->actingAs($user, 'web');

        $response = $this->postJson('/logout');

        $response->assertNoContent();

        $this->assertGuest('web');
    }
}
