<?php

use App\Http\Controllers\Api\AppointmentController;
use App\Http\Controllers\Api\CalendarController;
use App\Http\Controllers\Api\ClinicalDocumentController;
use App\Http\Controllers\Api\ClinicalRecordController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DentistAvailabilityController;
use App\Http\Controllers\Api\EquipmentController;
use App\Http\Controllers\Api\EquipmentMaintenanceController;
use App\Http\Controllers\Api\InventoryCategoryController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\InventoryItemController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OdontogramController;
use App\Http\Controllers\Api\PatientController;
use App\Http\Controllers\Api\PatientTreatmentController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\QuoteController;
use App\Http\Controllers\Api\RoomBlockController;
use App\Http\Controllers\Api\RoomController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\StaffController;
use App\Http\Controllers\Api\StockMovementController;
use App\Http\Controllers\Api\StudioScheduleController;
use App\Http\Controllers\Api\TreatmentCatalogController;
use App\Http\Controllers\Api\TreatmentCategoryController;
use App\Http\Controllers\Api\TreatmentPlanController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Authenticated user
|--------------------------------------------------------------------------
*/

Route::get('/user', function (Request $request) {
    $user = $request->user();

    return response()->json([
        'id' => $user->id,
        'name' => $user->name,
        'email' => $user->email,
        'email_verified_at' => $user->email_verified_at,

        'platform_roles' => $user->platformRoles()
            ->pluck('roles.slug')
            ->values()
            ->all(),
    ]);
})->middleware('auth:sanctum');

/*
|--------------------------------------------------------------------------
| Staff invitation acceptance
|--------------------------------------------------------------------------
*/

// New account acceptance.
Route::post('/staff/invitations/accept', [
    StaffController::class,
    'accept',
])
    ->middleware('throttle:5,1')
    ->name('api.staff.invitations.accept');

// Existing authenticated account acceptance.
Route::post('/staff/invitations/accept-authenticated', [
    StaffController::class,
    'acceptForAuthenticatedUser',
])
    ->middleware([
        'auth:sanctum',
        'throttle:5,1',
    ])
    ->name('api.staff.invitations.accept-authenticated');

/*
|--------------------------------------------------------------------------
| Authenticated and verified tenant routes
|--------------------------------------------------------------------------
*/

Route::middleware([
    'auth:sanctum',
    'verified',
])->group(function () {

    Route::get('/dashboard', DashboardController::class)
        ->name('api.dashboard');

    Route::get('/clinical-records', [
        ClinicalRecordController::class,
        'directory',
    ])
        ->middleware('tenant.permission:clinical.records.view')
        ->name('api.clinical-records.directory');

    /*
    |--------------------------------------------------------------------------
    | Patient CRM
    |--------------------------------------------------------------------------
    */

    Route::get('/patients', [
        PatientController::class,
        'index',
    ])
        ->middleware('tenant.permission:patients.view')
        ->name('api.patients.index');

    Route::post('/patients', [
        PatientController::class,
        'store',
    ])
        ->middleware('tenant.permission:patients.create')
        ->name('api.patients.store');

    Route::get('/patients/{patient}', [
        PatientController::class,
        'show',
    ])
        ->middleware('tenant.permission:patients.view')
        ->name('api.patients.show');

    Route::put('/patients/{patient}', [
        PatientController::class,
        'update',
    ])
        ->middleware('tenant.permission:patients.update')
        ->name('api.patients.update');

    Route::delete('/patients/{patient}', [
        PatientController::class,
        'destroy',
    ])
        ->middleware('tenant.permission:patients.archive')
        ->name('api.patients.destroy');

    Route::post('/patients/{patient}/restore', [
        PatientController::class,
        'restore',
    ])
        ->middleware('tenant.permission:patients.restore')
        ->name('api.patients.restore');

    /*
|--------------------------------------------------------------------------
| Clinical records
|--------------------------------------------------------------------------
*/

    Route::get('/patients/{patient}/clinical-records', [
        ClinicalRecordController::class,
        'index',
    ])
        ->middleware('tenant.permission:clinical.records.view')
        ->name('api.clinical-records.index');

    Route::post('/patients/{patient}/clinical-records', [
        ClinicalRecordController::class,
        'store',
    ])
        ->middleware('tenant.permission:clinical.records.create')
        ->name('api.clinical-records.store');

    Route::get('/patients/{patient}/clinical-records/{clinicalRecord}', [
        ClinicalRecordController::class,
        'show',
    ])
        ->middleware('tenant.permission:clinical.records.view')
        ->name('api.clinical-records.show');

    Route::put('/patients/{patient}/clinical-records/{clinicalRecord}', [
        ClinicalRecordController::class,
        'update',
    ])
        ->middleware('tenant.permission:clinical.records.update')
        ->name('api.clinical-records.update');

    Route::get('/calendar', CalendarController::class)
        ->middleware('tenant.permission:calendar.view')
        ->name('api.calendar.index');
    Route::get('/calendar/patients', [
        CalendarController::class,
        'searchPatients',
    ])
        ->middleware('tenant.permission:appointments.create')
        ->name('api.calendar.patients');

    /*
    |--------------------------------------------------------------------------
    | Clinical odontograms
    |--------------------------------------------------------------------------
    */

    Route::get('/patients/{patient}/odontograms', [
        OdontogramController::class,
        'index',
    ])
        ->middleware('tenant.permission:clinical.odontograms.view')
        ->name('api.odontograms.index');

    Route::post('/patients/{patient}/odontograms', [
        OdontogramController::class,
        'store',
    ])
        ->middleware('tenant.permission:clinical.odontograms.manage')
        ->name('api.odontograms.store');

    Route::get('/patients/{patient}/odontograms/{odontogram}', [
        OdontogramController::class,
        'show',
    ])
        ->middleware('tenant.permission:clinical.odontograms.view')
        ->name('api.odontograms.show');

    /*
    |--------------------------------------------------------------------------
    | Patient clinical treatments
    |--------------------------------------------------------------------------
    */

    Route::get('/patients/{patient}/treatments', [
        PatientTreatmentController::class,
        'index',
    ])
        ->middleware('tenant.permission:clinical.treatments.view')
        ->name('api.patient-treatments.index');

    Route::post('/patients/{patient}/treatments', [
        PatientTreatmentController::class,
        'store',
    ])
        ->middleware('tenant.permission:clinical.treatments.create')
        ->name('api.patient-treatments.store');

    Route::get('/patients/{patient}/treatments/{patientTreatment}', [
        PatientTreatmentController::class,
        'show',
    ])
        ->middleware('tenant.permission:clinical.treatments.view')
        ->name('api.patient-treatments.show');

    Route::put('/patients/{patient}/treatments/{patientTreatment}', [
        PatientTreatmentController::class,
        'update',
    ])
        ->middleware('tenant.permission:clinical.treatments.update')
        ->name('api.patient-treatments.update');

    /*
    |--------------------------------------------------------------------------
    | Patient treatment plans
    |--------------------------------------------------------------------------
    */

    Route::get('/patients/{patient}/treatment-plans', [
        TreatmentPlanController::class,
        'index',
    ])
        ->middleware('tenant.permission:treatment-plans.view')
        ->name('api.treatment-plans.index');

    Route::post('/patients/{patient}/treatment-plans', [
        TreatmentPlanController::class,
        'store',
    ])
        ->middleware('tenant.permission:treatment-plans.create')
        ->name('api.treatment-plans.store');

    Route::get('/patients/{patient}/treatment-plans/{treatmentPlan}', [
        TreatmentPlanController::class,
        'show',
    ])
        ->middleware('tenant.permission:treatment-plans.view')
        ->name('api.treatment-plans.show');

    Route::put('/patients/{patient}/treatment-plans/{treatmentPlan}', [
        TreatmentPlanController::class,
        'update',
    ])
        ->middleware('tenant.permission:treatment-plans.update')
        ->name('api.treatment-plans.update');
    /*
    |--------------------------------------------------------------------------
    | Clinical documents and radiographs
    |--------------------------------------------------------------------------
    */

    Route::get('/patients/{patient}/clinical-documents', [
        ClinicalDocumentController::class,
        'index',
    ])
        ->middleware('tenant.permission:clinical.documents.view')
        ->name('api.clinical-documents.index');

    Route::post('/patients/{patient}/clinical-documents', [
        ClinicalDocumentController::class,
        'store',
    ])
        ->middleware('tenant.permission:clinical.documents.upload')
        ->name('api.clinical-documents.store');

    Route::get('/patients/{patient}/clinical-documents/{clinicalDocument}/download', [
        ClinicalDocumentController::class,
        'download',
    ])
        ->middleware('tenant.permission:clinical.documents.view')
        ->name('api.clinical-documents.download');

    // Appointment management

    Route::post('/appointments', [
        AppointmentController::class,
        'store',
    ])
        ->middleware('tenant.permission:appointments.create')
        ->name('api.appointments.store');

    Route::put('/appointments/{appointment}', [
        AppointmentController::class,
        'update',
    ])
        ->middleware('tenant.permission:appointments.update')
        ->name('api.appointments.update');

    Route::patch('/appointments/{appointment}/status', [
        AppointmentController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:appointments.status.update')
        ->name('api.appointments.status');

    Route::delete('/appointments/{appointment}', [
        AppointmentController::class,
        'destroy',
    ])
        ->middleware('tenant.permission:appointments.cancel')
        ->name('api.appointments.destroy');

    /*
    |--------------------------------------------------------------------------
    | Schedule overview
    |--------------------------------------------------------------------------
    */

    Route::get('/schedule', [
        ScheduleController::class,
        'index',
    ])
        ->middleware('tenant.permission:availability.view')
        ->name('api.schedule.index');

    /*
    |--------------------------------------------------------------------------
    | Studio business hours
    |--------------------------------------------------------------------------
    */

    Route::post('/schedule/business-hours', [
        StudioScheduleController::class,
        'storeBusinessHour',
    ])
        ->middleware('tenant.permission:studio.hours.manage')
        ->name('api.schedule.business-hours.store');

    Route::put('/schedule/business-hours/{businessHour}', [
        StudioScheduleController::class,
        'updateBusinessHour',
    ])
        ->middleware('tenant.permission:studio.hours.manage')
        ->name('api.schedule.business-hours.update');

    Route::delete('/schedule/business-hours/{businessHour}', [
        StudioScheduleController::class,
        'destroyBusinessHour',
    ])
        ->middleware('tenant.permission:studio.hours.manage')
        ->name('api.schedule.business-hours.destroy');

    /*
    |--------------------------------------------------------------------------
    | Studio closures and holidays
    |--------------------------------------------------------------------------
    */

    Route::post('/schedule/closures', [
        StudioScheduleController::class,
        'storeClosure',
    ])
        ->middleware('tenant.permission:studio.closures.manage')
        ->name('api.schedule.closures.store');

    Route::put('/schedule/closures/{closure}', [
        StudioScheduleController::class,
        'updateClosure',
    ])
        ->middleware('tenant.permission:studio.closures.manage')
        ->name('api.schedule.closures.update');

    Route::delete('/schedule/closures/{closure}', [
        StudioScheduleController::class,
        'destroyClosure',
    ])
        ->middleware('tenant.permission:studio.closures.manage')
        ->name('api.schedule.closures.destroy');

    /*
    |--------------------------------------------------------------------------
    | Dentist availability
    |--------------------------------------------------------------------------
    */

    Route::post('/schedule/availabilities', [
        DentistAvailabilityController::class,
        'store',
    ])
        ->middleware('tenant.permission:availability.manage')
        ->name('api.schedule.availabilities.store');

    Route::put('/schedule/availabilities/{availability}', [
        DentistAvailabilityController::class,
        'update',
    ])
        ->middleware('tenant.permission:availability.manage')
        ->name('api.schedule.availabilities.update');

    Route::delete('/schedule/availabilities/{availability}', [
        DentistAvailabilityController::class,
        'destroy',
    ])
        ->middleware('tenant.permission:availability.manage')
        ->name('api.schedule.availabilities.destroy');

    /*
    |--------------------------------------------------------------------------
    | Professional time-off
    |--------------------------------------------------------------------------
    */

    Route::post('/schedule/time-off', [
        DentistAvailabilityController::class,
        'requestTimeOff',
    ])
        ->middleware('tenant.permission:availability.request')
        ->name('api.schedule.time-off.store');

    Route::patch('/schedule/time-off/{timeOff}/review', [
        DentistAvailabilityController::class,
        'reviewTimeOff',
    ])
        ->middleware('tenant.permission:availability.review')
        ->name('api.schedule.time-off.review');

    /*
    |--------------------------------------------------------------------------
    | Room blocks
    |--------------------------------------------------------------------------
    */

    Route::post('/schedule/room-blocks', [
        RoomBlockController::class,
        'store',
    ])
        ->middleware('tenant.permission:rooms.block')
        ->name('api.schedule.room-blocks.store');

    Route::put('/schedule/room-blocks/{roomBlock}', [
        RoomBlockController::class,
        'update',
    ])
        ->middleware('tenant.permission:rooms.block')
        ->name('api.schedule.room-blocks.update');

    Route::delete('/schedule/room-blocks/{roomBlock}', [
        RoomBlockController::class,
        'destroy',
    ])
        ->middleware('tenant.permission:rooms.block')
        ->name('api.schedule.room-blocks.destroy');

    /*
|--------------------------------------------------------------------------
| Room management
|--------------------------------------------------------------------------
*/

    Route::get('/rooms', [
        RoomController::class,
        'index',
    ])
        ->middleware('tenant.permission:rooms.view')
        ->name('api.rooms.index');

    Route::post('/rooms', [
        RoomController::class,
        'store',
    ])
        ->middleware('tenant.permission:rooms.create')
        ->name('api.rooms.store');

    Route::get('/rooms/{room}', [
        RoomController::class,
        'show',
    ])
        ->middleware('tenant.permission:rooms.view')
        ->name('api.rooms.show');

    Route::put('/rooms/{room}', [
        RoomController::class,
        'update',
    ])
        ->middleware('tenant.permission:rooms.update')
        ->name('api.rooms.update');

    Route::patch('/rooms/{room}/status', [
        RoomController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:rooms.status.update')
        ->name('api.rooms.status');

    /*
    |--------------------------------------------------------------------------
    | Equipment management
    |--------------------------------------------------------------------------
    */

    Route::get('/equipments', [
        EquipmentController::class,
        'index',
    ])
        ->middleware('tenant.permission:equipment.view')
        ->name('api.equipments.index');

    Route::post('/equipments', [
        EquipmentController::class,
        'store',
    ])
        ->middleware('tenant.permission:equipment.create')
        ->name('api.equipments.store');

    Route::get('/equipments/{equipment}', [
        EquipmentController::class,
        'show',
    ])
        ->middleware('tenant.permission:equipment.view')
        ->name('api.equipments.show');

    Route::put('/equipments/{equipment}', [
        EquipmentController::class,
        'update',
    ])
        ->middleware('tenant.permission:equipment.update')
        ->name('api.equipments.update');

    Route::patch('/equipments/{equipment}/status', [
        EquipmentController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:equipment.status.update')
        ->name('api.equipments.status');

    /*
    |--------------------------------------------------------------------------
    | Equipment maintenance management
    |--------------------------------------------------------------------------
    */

    Route::get('/equipment-maintenances', [
        EquipmentMaintenanceController::class,
        'index',
    ])
        ->middleware('tenant.permission:equipment.maintenance.view')
        ->name('api.equipment-maintenances.index');

    Route::post('/equipment-maintenances', [
        EquipmentMaintenanceController::class,
        'store',
    ])
        ->middleware('tenant.permission:equipment.maintenance.create')
        ->name('api.equipment-maintenances.store');

    Route::get('/equipment-maintenances/{maintenance}', [
        EquipmentMaintenanceController::class,
        'show',
    ])
        ->middleware('tenant.permission:equipment.maintenance.view')
        ->name('api.equipment-maintenances.show');

    Route::put('/equipment-maintenances/{maintenance}', [
        EquipmentMaintenanceController::class,
        'update',
    ])
        ->middleware('tenant.permission:equipment.maintenance.update')
        ->name('api.equipment-maintenances.update');

    Route::patch('/equipment-maintenances/{maintenance}/status', [
        EquipmentMaintenanceController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:equipment.maintenance.status.update')
        ->name('api.equipment-maintenances.status');

    /*
    |--------------------------------------------------------------------------
    | Inventory management
    |--------------------------------------------------------------------------
    */

    // Inventory summary.
    Route::get('/inventory/summary', [
        InventoryController::class,
        'summary',
    ])
        ->middleware('tenant.permission:inventory.view')
        ->name('api.inventory.summary');

    // Inventory categories.
    Route::get('/inventory/categories', [
        InventoryCategoryController::class,
        'index',
    ])
        ->middleware('tenant.permission:inventory.view')
        ->name('api.inventory.categories.index');

    Route::post('/inventory/categories', [
        InventoryCategoryController::class,
        'store',
    ])
        ->middleware('tenant.permission:inventory.categories.manage')
        ->name('api.inventory.categories.store');

    Route::put('/inventory/categories/{category}', [
        InventoryCategoryController::class,
        'update',
    ])
        ->middleware('tenant.permission:inventory.categories.manage')
        ->name('api.inventory.categories.update');

    Route::patch('/inventory/categories/{category}/status', [
        InventoryCategoryController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:inventory.categories.manage')
        ->name('api.inventory.categories.status');

    // Inventory items.
    Route::get('/inventory/items', [
        InventoryItemController::class,
        'index',
    ])
        ->middleware('tenant.permission:inventory.view')
        ->name('api.inventory.items.index');

    Route::post('/inventory/items', [
        InventoryItemController::class,
        'store',
    ])
        ->middleware('tenant.permission:inventory.items.create')
        ->name('api.inventory.items.store');

    Route::get('/inventory/items/{item}', [
        InventoryItemController::class,
        'show',
    ])
        ->middleware('tenant.permission:inventory.view')
        ->name('api.inventory.items.show');

    Route::put('/inventory/items/{item}', [
        InventoryItemController::class,
        'update',
    ])
        ->middleware('tenant.permission:inventory.items.update')
        ->name('api.inventory.items.update');

    Route::patch('/inventory/items/{item}/status', [
        InventoryItemController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:inventory.items.status.update')
        ->name('api.inventory.items.status');

    // Stock movements.
    Route::get('/inventory/movements', [
        StockMovementController::class,
        'index',
    ])
        ->middleware('tenant.permission:inventory.movements.view')
        ->name('api.inventory.movements.index');

    Route::post('/inventory/items/{item}/movements', [
        StockMovementController::class,
        'store',
    ])
        ->middleware('tenant.permission:inventory.movements.create')
        ->name('api.inventory.items.movements.store');
    /*
|--------------------------------------------------------------------------
| Treatment categories
|--------------------------------------------------------------------------
*/

    Route::get('/treatment-categories', [
        TreatmentCategoryController::class,
        'index',
    ])
        ->middleware('tenant.permission:treatments.catalog.view')
        ->name('api.treatment-categories.index');

    Route::post('/treatment-categories', [
        TreatmentCategoryController::class,
        'store',
    ])
        ->middleware('tenant.permission:treatments.categories.manage')
        ->name('api.treatment-categories.store');

    Route::put('/treatment-categories/{category}', [
        TreatmentCategoryController::class,
        'update',
    ])
        ->middleware('tenant.permission:treatments.categories.manage')
        ->name('api.treatment-categories.update');

    Route::patch('/treatment-categories/{category}/status', [
        TreatmentCategoryController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:treatments.categories.manage')
        ->name('api.treatment-categories.status');

    /*
    |--------------------------------------------------------------------------
    | Treatment catalog
    |--------------------------------------------------------------------------
    */

    Route::get('/treatments', [
        TreatmentCatalogController::class,
        'index',
    ])
        ->middleware('tenant.permission:treatments.catalog.view')
        ->name('api.treatments.index');

    Route::post('/treatments', [
        TreatmentCatalogController::class,
        'store',
    ])
        ->middleware('tenant.permission:treatments.catalog.manage')
        ->name('api.treatments.store');

    Route::put('/treatments/{treatment}', [
        TreatmentCatalogController::class,
        'update',
    ])
        ->middleware('tenant.permission:treatments.catalog.manage')
        ->name('api.treatments.update');

    Route::patch('/treatments/{treatment}/status', [
        TreatmentCatalogController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:treatments.catalog.manage')
        ->name('api.treatments.status');

    /*
    |--------------------------------------------------------------------------
    | Quotes
    |--------------------------------------------------------------------------
    */

    Route::get('/quotes', [
        QuoteController::class,
        'index',
    ])
        ->middleware('tenant.permission:quotes.view')
        ->name('api.quotes.index');

    Route::get('/quotes/options', [
        QuoteController::class,
        'options',
    ])
        ->middleware('tenant.permission:quotes.create')
        ->name('api.quotes.options');

    Route::post('/quotes', [
        QuoteController::class,
        'store',
    ])
        ->middleware('tenant.permission:quotes.create')
        ->name('api.quotes.store');

    Route::get('/quotes/{quote}', [
        QuoteController::class,
        'show',
    ])
        ->middleware('tenant.permission:quotes.view')
        ->name('api.quotes.show');

    Route::put('/quotes/{quote}', [
        QuoteController::class,
        'update',
    ])
        ->middleware('tenant.permission:quotes.update')
        ->name('api.quotes.update');

    Route::patch('/quotes/{quote}/status', [
        QuoteController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:quotes.status.update')
        ->name('api.quotes.status');

    /*
    |--------------------------------------------------------------------------
    | Invoices
    |--------------------------------------------------------------------------
    */

    Route::get('/invoices', [
        InvoiceController::class,
        'index',
    ])
        ->middleware('tenant.permission:invoices.view')
        ->name('api.invoices.index');

    Route::get('/invoices/options', [
        InvoiceController::class,
        'options',
    ])
        ->middleware('tenant.permission:invoices.create')
        ->name('api.invoices.options');

    Route::post('/invoices', [
        InvoiceController::class,
        'store',
    ])
        ->middleware('tenant.permission:invoices.create')
        ->name('api.invoices.store');

    Route::get('/invoices/{invoice}', [
        InvoiceController::class,
        'show',
    ])
        ->middleware('tenant.permission:invoices.view')
        ->name('api.invoices.show');

    Route::put('/invoices/{invoice}', [
        InvoiceController::class,
        'update',
    ])
        ->middleware('tenant.permission:invoices.update')
        ->name('api.invoices.update');

    Route::post('/invoices/{invoice}/issue', [
        InvoiceController::class,
        'issue',
    ])
        ->middleware('tenant.permission:invoices.issue')
        ->name('api.invoices.issue');

    Route::patch('/invoices/{invoice}/void', [
        InvoiceController::class,
        'void',
    ])
        ->middleware('tenant.permission:invoices.void')
        ->name('api.invoices.void');

    /*
    |--------------------------------------------------------------------------
    | Payments
    |--------------------------------------------------------------------------
    */

    Route::get('/payments', [
        PaymentController::class,
        'index',
    ])
        ->middleware('tenant.permission:payments.view')
        ->name('api.payments.index');

    /*
     * Must be declared before /payments/{payment}.
     */
    Route::get('/payments/invoice-options', [
        PaymentController::class,
        'invoiceOptions',
    ])
        ->middleware('tenant.permission:payments.create')
        ->name('api.payments.invoice-options');

    Route::post('/payments', [
        PaymentController::class,
        'store',
    ])
        ->middleware('tenant.permission:payments.create')
        ->name('api.payments.store');

    Route::get('/payments/{payment}', [
        PaymentController::class,
        'show',
    ])
        ->middleware('tenant.permission:payments.view')
        ->name('api.payments.show');

    Route::patch('/payments/{payment}/status', [
        PaymentController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:payments.status.update')
        ->name('api.payments.status');

    Route::post('/payments/{payment}/refunds', [
        PaymentController::class,
        'storeRefund',
    ])
        ->middleware('tenant.permission:payments.refunds.create')
        ->name('api.payments.refunds.store');

    Route::patch('/payments/{payment}/refunds/{refund}/status', [
        PaymentController::class,
        'updateRefundStatus',
    ])
        ->middleware('tenant.permission:payments.refunds.status.update')
        ->name('api.payments.refunds.status');

    /*
    |--------------------------------------------------------------------------
    | Staff management
    |--------------------------------------------------------------------------
    */

    Route::get('/staff', [
        StaffController::class,
        'index',
    ])
        ->middleware('tenant.permission:staff.view')
        ->name('api.staff.index');

    // Static routes must precede /staff/{staff}.
    Route::get('/staff/roles', [
        StaffController::class,
        'roles',
    ])
        ->middleware('tenant.permission:staff.view')
        ->name('api.staff.roles');

    Route::get('/staff/invitations', [
        StaffController::class,
        'invitations',
    ])
        ->middleware('tenant.permission:staff.invitations.view')
        ->name('api.staff.invitations.index');

    Route::post('/staff/invitations', [
        StaffController::class,
        'storeInvitation',
    ])
        ->middleware('tenant.permission:staff.invite')
        ->name('api.staff.invitations.store');

    Route::delete('/staff/invitations/{invitation}', [
        StaffController::class,
        'revokeInvitation',
    ])
        ->middleware('tenant.permission:staff.invitations.revoke')
        ->name('api.staff.invitations.destroy');

    Route::get('/staff/{staff}', [
        StaffController::class,
        'show',
    ])
        ->middleware('tenant.permission:staff.view')
        ->name('api.staff.show');

    Route::put('/staff/{staff}', [
        StaffController::class,
        'update',
    ])
        ->middleware('tenant.permission:staff.manage')
        ->name('api.staff.update');

    Route::patch('/staff/{staff}/status', [
        StaffController::class,
        'updateStatus',
    ])
        ->middleware('tenant.permission:staff.status.update')
        ->name('api.staff.status');

    /*
|--------------------------------------------------------------------------
| Notification center
|--------------------------------------------------------------------------
*/

    // Unread notifications count.
    Route::get('/notifications/unread-count', [
        NotificationController::class,
        'unreadCount',
    ])
        ->middleware('tenant.permission:notifications.view')
        ->name('api.notifications.unread-count');

    // Notification directory.
    Route::get('/notifications', [
        NotificationController::class,
        'index',
    ])
        ->middleware('tenant.permission:notifications.view')
        ->name('api.notifications.index');

    // Mark all notifications as read.
    Route::patch('/notifications/read-all', [
        NotificationController::class,
        'markAllAsRead',
    ])
        ->middleware('tenant.permission:notifications.manage')
        ->name('api.notifications.read-all');

    // Mark one notification as read.
    Route::patch('/notifications/{notification}/read', [
        NotificationController::class,
        'markAsRead',
    ])
        ->middleware('tenant.permission:notifications.manage')
        ->name('api.notifications.read');

    // Mark one notification as unread.
    Route::patch('/notifications/{notification}/unread', [
        NotificationController::class,
        'markAsUnread',
    ])
        ->middleware('tenant.permission:notifications.manage')
        ->name('api.notifications.unread');

    // Delete one notification.
    Route::delete('/notifications/{notification}', [
        NotificationController::class,
        'destroy',
    ])
        ->middleware('tenant.permission:notifications.manage')
        ->name('api.notifications.destroy');

});
