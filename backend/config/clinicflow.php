<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Document Versions
    |--------------------------------------------------------------------------
    |
    | Increment these values whenever the corresponding legal document
    | is revised and a new version must be accepted.
    |
    */

    'documents' => [

        'terms_version' => env('CLINICFLOW_TERMS_VERSION', '1.0'),

        'privacy_version' => env('CLINICFLOW_PRIVACY_VERSION', '1.0'),

    ],

];
